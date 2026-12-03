import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { FordLandscape } from "./ford-landscape";
import { loadModel } from "./model-assets";

export async function buildFordDressing(
	scene: Scene,
	field: FordLandscape,
	height: (x: number, z: number) => number,
) {
	const ids = [
		"gen-boat",
		"gen-cart",
		"gen-hut-a",
		"gen-hut-b",
		"gate",
		"ruin",
		"tent",
		"fire",
		"wheat",
		"fence",
	] as const;
	const models = new Map(
		await Promise.all(
			ids.map(async (id) => {
				// shortcut: generated models are not in the model manifest yet; add them with their provenance before merging.
				const model = await loadModel(
					scene,
					id as Parameters<typeof loadModel>[1],
				);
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
	// The wrecked ferry lies beached and tilted on the bank.
	const hull = place("gen-boat", ferryX + 4, ferryZ + 3.2, 1, 0.88, -0.1);
	hull.rotation.z = 0.18;
	const cart = place("gen-cart", ferryX - 2, ferryZ + 5.2, 1, -0.95);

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
				place(
					dx % 2 ? "gen-hut-a" : "gen-hut-b",
					x + dx,
					z + dz,
					1,
					yaw,
					-0.05,
				);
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
				place("gen-hut-b", px + 2.2, pz + 4.8, 1, -1, -0.05);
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
		}
	}

	return { cart, campfires, modelCount: models.size };
}
