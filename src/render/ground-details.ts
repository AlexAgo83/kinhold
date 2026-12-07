import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import {
	Matrix,
	Quaternion,
	Vector3,
} from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import "@babylonjs/core/Meshes/thinInstanceMesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { finishScale } from "./bench-off";
import { type DetailKind, detailKinds, placeDetails } from "./ground-variation";

type Shape = { positions: number[]; indices: number[]; colour: string };

/** Low-poly shapes, a few centimetres to a hand across, coloured per vertex. */
const shapes: Record<DetailKind, Shape> = {
	// A flattened octahedron.
	pebble: {
		positions: [
			0.09, 0.012, 0, -0.09, 0.012, 0, 0, 0.012, 0.065, 0, 0.012, -0.065, 0,
			0.05, 0,
		],
		indices: [0, 4, 2, 2, 4, 1, 1, 4, 3, 3, 4, 0],
		colour: "#77716a",
	},
	// Four blades leaning out from the root, wide seen from above.
	tuft: {
		positions: [
			-0.03, 0, 0, 0.03, 0, 0, 0.02, 0.2, 0.18, 0, 0, -0.03, 0, 0, 0.03, 0.18,
			0.18, -0.02, -0.03, 0, 0, 0.03, 0, 0, -0.02, 0.2, -0.18, 0, 0, -0.03, 0,
			0, 0.03, -0.18, 0.18, 0.02,
		],
		indices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
		colour: "#5f7a34",
	},
	// A stem and a head that faces the sky.
	flower: {
		positions: [
			-0.006, 0, 0, 0.006, 0, 0, 0, 0.14, 0, -0.06, 0.14, -0.06, 0.06, 0.14,
			-0.06, 0.06, 0.15, 0.06, -0.06, 0.15, 0.06,
		],
		indices: [0, 1, 2, 3, 4, 5, 3, 5, 6],
		colour: "#e8d35a",
	},
	// A leaf lying flat, a little curled.
	leaf: {
		positions: [
			-0.08, 0.014, 0, 0, 0.005, 0.04, 0.08, 0.014, 0, 0, 0.005, -0.04,
		],
		indices: [0, 1, 2, 0, 2, 3],
		colour: "#7a4f26",
	},
};

const materials = new WeakMap<Scene, StandardMaterial>();
function detailMaterial(scene: Scene) {
	let material = materials.get(scene);
	if (!material) {
		material = new StandardMaterial("ground-detail", scene);
		material.specularColor = Color3.Black();
		material.backFaceCulling = false;
		materials.set(scene, material);
		scene.onDisposeObservable.addOnce(() => materials.delete(scene));
	}
	return material;
}

function shapeMesh(scene: Scene, kind: DetailKind) {
	const { positions, indices, colour } = shapes[kind];
	const { r, g, b } = Color3.FromHexString(colour);
	const data = new VertexData();
	data.positions = positions;
	data.indices = indices;
	data.colors = positions.flatMap((_, i) => (i % 3 ? [] : [r, g, b, 1]));
	// Lit as the ground under them: thin upright blades would otherwise read black from above.
	data.normals = positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
	const mesh = new Mesh(`ground-cover-detail-${kind}`, scene);
	data.applyToMesh(mesh);
	mesh.material = detailMaterial(scene);
	mesh.isPickable = false;
	return mesh;
}

/**
 * Pebbles, tufts, flowers and dead leaves over one square of near ground, baked once as thin
 * instances and parented to the ground mesh so they go with it. Nothing moves, so reduced motion
 * needs nothing more; their number scales with the preset's vegetation share (half on low).
 */
export function addGroundDetails(
	ground: Mesh,
	x0: number,
	z0: number,
	side: number,
	height: (x: number, z: number) => number,
	water?: (x: number, z: number) => number,
) {
	const share = finishScale("vegetation");
	if (share <= 0) return;
	const scene = ground.getScene();
	const transform = Matrix.Identity();
	const scale = Vector3.One();
	const position = Vector3.Zero();
	// Quarters keep each mesh to a couple of thousand instances: a capture lost the figures past about eight thousand.
	const quarter = side / 2;
	for (const [dx, dz] of [
		[0, 0],
		[1, 0],
		[0, 1],
		[1, 1],
	] as const) {
		const placed = placeDetails(
			x0 + dx * quarter,
			z0 + dz * quarter,
			quarter,
			share,
			height,
			water,
		);
		for (const kind of detailKinds) {
			const values = placed[kind];
			if (!values.length) continue;
			const buffer = new Float32Array((values.length / 5) * 16);
			for (let i = 0, at = 0; i < values.length; i += 5, at += 16) {
				const [x = 0, y = 0, z = 0, turn = 0, size = 1] = values.slice(
					i,
					i + 5,
				);
				position.set(x, y, z);
				scale.setAll(size);
				Matrix.ComposeToRef(
					scale,
					Quaternion.RotationYawPitchRoll(turn, 0, 0),
					position,
					transform,
				);
				transform.copyToArray(buffer, at);
			}
			const mesh = shapeMesh(scene, kind);
			// Named as ground cover: it casts no shadow, as the light setup decides by name.
			mesh.thinInstanceSetBuffer("matrix", buffer, 16, true);
			mesh.thinInstanceRefreshBoundingInfo(false);
			mesh.parent = ground;
			mesh.freezeWorldMatrix();
		}
	}
}
