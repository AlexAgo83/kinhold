import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { FordLandscape } from "./ford-landscape";
import { loadModel } from "./model-assets";
import { seeded } from "./terrain";

export async function buildFerryDressing(
	scene: Scene,
	field: FordLandscape,
	height: (x: number, z: number) => number,
) {
	const ids = [
		"ferry",
		"wreckage",
		"cart",
		"hut",
		"gate",
		"ruin",
		"tent",
		"fire",
		"tree",
		"tree-low",
		"pine",
		"rock",
		"grass",
		"reeds",
		"slab",
		"wheat",
		"fence",
	] as const;
	const models = new Map(
		await Promise.all(
			ids.map(async (id) => {
				const model = await loadModel(scene, id);
				model.addAllToScene();
				const meshes = model.meshes.filter(
					(mesh): mesh is Mesh =>
						mesh instanceof Mesh && mesh.getTotalVertices() > 0,
				);
				for (const mesh of meshes) {
					mesh.isPickable = false;
					mesh.computeWorldMatrix(true);
					mesh.isVisible = false;
				}
				return [id, meshes] as const;
			}),
		),
	);
	const tree = models.get("tree") ?? [];
	const low = models.get("tree-low") ?? [];
	for (const mesh of tree) {
		const simpler = low.find(
			({ material }) => material?.name === mesh.material?.name,
		);
		if (simpler) mesh.addLODLevel(45, simpler);
		mesh.addLODLevel(145, null);
	}
	for (const id of ["grass", "reeds", "wheat", "rock", "pine"] as const)
		for (const mesh of models.get(id) ?? [])
			mesh.addLODLevel(id === "pine" ? 145 : id === "rock" ? 82 : 56, null);

	function place(
		id: (typeof ids)[number],
		x: number,
		z: number,
		scale: number | [number, number, number],
		yaw = 0,
		lift = 0,
	) {
		const root = new TransformNode(id, scene);
		root.position.set(x, height(x, z) + lift, z);
		root.rotation.y = yaw;
		if (typeof scale === "number") root.scaling.setAll(scale);
		else root.scaling.set(...scale);
		for (const source of models.get(id) ?? []) {
			const instance = source.createInstance(id);
			instance.parent = root;
			instance.rotationQuaternion = Quaternion.Identity();
			source
				.getWorldMatrix()
				.decompose(
					instance.scaling,
					instance.rotationQuaternion,
					instance.position,
				);
			instance.isPickable = false;
		}
		return root;
	}
	const { x: ferryX, y: ferryZ } = field.ferry;
	const hull = place(
		"ferry",
		ferryX + 4,
		ferryZ + 3.2,
		[1.35, 1.4, 1.8],
		0.88,
		0.08,
	);
	hull.rotation.z = 0.62;
	hull.rotation.x = -0.22;
	place("wreckage", ferryX + 5.2, ferryZ + 3, 0.87, -0.1, -0.15).rotation.z =
		0.3;
	place("wreckage", ferryX + 1.8, ferryZ + 4.4, 0.62, 1.16, -0.25).rotation.x =
		0.35;
	const cart = place(
		"cart",
		ferryX - 2,
		ferryZ + 5.2,
		[0.94, 0.96, 0.9],
		-0.95,
	);
	place("fire", ferryX, ferryZ - 2, 2.2, 0, 0.08);

	const campfires: Vector3[] = [];
	for (const { x, z, kind } of field.landmarks) {
		if (kind === "village") {
			for (const [dx, dz, yaw] of [
				[-5, -6, 0.3],
				[3, -6, -0.5],
				[10, -2, -0.9],
				[-2, 5, 2.2],
				[7, 7, 2.85],
			] as const)
				place("hut", x + dx, z + dz, [1.2, 0.53, 1.16], yaw, -0.35);
			for (const [dx, dz] of [
				[-10, 12],
				[7, 17],
			] as const) {
				for (let row = 0; row < 3; row++) {
					for (let clump = 0; clump < 7; clump++)
						place(
							"wheat",
							x + dx + clump * 0.85,
							z + dz + row * 1.1,
							1.28,
							0.17 * clump,
							0.05,
						);
				}
				for (let i = 0; i < 4; i++)
					place(
						"fence",
						x + dx + i * 1.7,
						z + dz + 3.1,
						[1.7, 2.8, 1],
						0,
						0.16,
					);
			}
		} else if (kind === "post") {
			// The simulation's toll site is east of the water. Dress both ends of its approach.
			const bank = field.riverCenter(field.crossing) + 10;
			for (const [px, pz] of [
				[x, z],
				[bank, field.crossing],
			] as const) {
				place("hut", px + 2.2, pz + 4.8, [0.91, 0.42, 0.95], -1, -0.26);
				for (const side of [-1, 1])
					place(
						"gate",
						px,
						pz + side * 3.25,
						[2.8, 5.4, 3.2],
						Math.PI / 2,
						0.2,
					);
			}
		} else if (kind === "camp") {
			for (const [dx, dz, yaw] of [
				[-3, -4, 0.7],
				[4, -3, -0.8],
				[5, 4, -2.3],
				[-3, 4, 2.2],
			] as const)
				place("tent", x + dx, z + dz, [5.4, 4.7, 6], yaw, 0.1);
			place("fire", x, z, 2.8, 0, 0.12);
			campfires.push(new Vector3(x, height(x, z), z));
		} else if (kind === "ruin") {
			for (const [dx, dz, yaw, tall] of [
				[-4, 1, Math.PI / 2, 4],
				[-4, -4, 0, 3.1],
				[1, -4, 0.12, 4.5],
				[4, -1, 1.62, 2.7],
				[2, 4, 0.09, 1.65],
			] as const)
				place("ruin", x + dx, z + dz, [5.2, tall, 4.4], yaw, -0.18);
			for (let i = 0; i < 13; i++)
				place(
					"rock",
					x + 7 * Math.sin(i * 2.1),
					z + 6 * Math.cos(i * 1.3),
					0.9 + (i % 3) * 0.55,
					i,
					0.1,
				);
		}
	}

	const crossing = field.crossing;
	for (let col = -4; col <= 4; col += 1.65) {
		for (let row = -3; row <= 3; row += 1.3) {
			const z = crossing + row;
			const x = field.riverCenter(z) + col + 0.25 * Math.sin(row + col);
			place(
				"slab",
				x,
				z,
				[3.8, 2.1, 3.3],
				Math.sin(row * 2 + col) * 0.55,
				Math.max(0.11 - height(x, z), 0.12),
			);
		}
	}
	for (let i = -22; i <= 22; i++) {
		const z = crossing + i * 3.7;
		if (Math.abs(i) < 2) continue;
		for (const side of [-1, 1]) {
			const r = seeded(i, side, 76);
			const x = field.riverCenter(z) + side * (4.4 + r * 2);
			place("reeds", x, z, 2.3 + r * 2, i, 0.1);
			place("grass", x + side * 0.9, z + r, 2.6, i + 1, 0.14);
		}
	}
	for (let i = 0; i < 120; i++) {
		const z = 25 + seeded(i, 2, 131) * (field.side - 50);
		const x =
			field.riverCenter(z) + (i % 2 ? -1 : 1) * (12 + seeded(i, 3, 131) * 156);
		const occupied =
			Math.hypot(x - ferryX, z - ferryZ) < 19 ||
			field.landmarks.some((site) => Math.hypot(x - site.x, z - site.z) < 25) ||
			Math.abs(z - crossing) < 10;
		if (occupied) continue;
		const r = seeded(i, 4, 131);
		place(i % 4 === 0 ? "pine" : "tree", x, z, 4.4 + r * 4.7, i, 0.08);
		if (i % 3 === 0) place("rock", x + 3, z - 1, 2.5 + r * 3, i, 0.06);
	}
	for (const [dx, dz, size] of [
		[-8, -16, 5.8],
		[-15, 7, 7],
		[14, -12, 6],
		[16, 14, 8],
		[-9, 15, 6.3],
	] as const)
		place("tree", ferryX + dx, ferryZ + dz, size, size, 0.2);

	return { cart, campfires, modelCount: models.size };
}
