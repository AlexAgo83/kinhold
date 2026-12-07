import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { ChestAction } from "../sim/field-orders";
import type { MapPoint } from "../sim/point";
import { fordMaterial } from "./ford-pawns";

export function regionChest(
	scene: Scene,
	point: MapPoint,
	height: number,
	player: TransformNode,
) {
	const root = new TransformNode("mill-chest", scene);
	root.position.set(point.x, height, point.y);
	const wood = fordMaterial(scene, "chest-wood", "#835936", false);
	const iron = fordMaterial(scene, "chest-iron", "#4d473d", false);
	function part(
		name: string,
		width: number,
		height: number,
		depth: number,
		y: number,
		x = 0,
		z = 0,
	) {
		const mesh = CreateBox(name, { width, height, depth }, scene);
		mesh.parent = root;
		mesh.position.set(x, y, z);
		mesh.material = wood;
		return mesh;
	}
	part("chest-base", 0.94, 0.16, 0.56, 0.18);
	part("chest-back", 0.94, 0.28, 0.07, 0.37, 0, 0.25);
	part("chest-front", 0.94, 0.28, 0.07, 0.37, 0, -0.25);
	for (const x of [-0.43, 0.43]) part("chest-side", 0.08, 0.28, 0.44, 0.37, x);
	const lid = part("chest-lid", 1.02, 0.12, 0.62, 0.54);
	part("chest-lock", 0.15, 0.19, 0.06, 0.46, 0, -0.29).material = iron;
	for (const x of [-0.32, 0.32]) {
		const band = part("chest-band", 0.065, 0.013, 0.625, 0.066, x);
		band.parent = lid;
		band.material = iron;
	}
	const meshes = root.getChildMeshes();
	return {
		root,
		picks: (mesh: AbstractMesh) => meshes.includes(mesh),
		dispose: () => root.dispose(),
		get position() {
			const { x, z } = root.getAbsolutePosition();
			return { x, y: z };
		},
		get centre() {
			return root.getAbsolutePosition().add(lid.position);
		},
		act(action: ChestAction) {
			if (action === "open" || action === "search") {
				lid.rotation.x = -1.05;
				lid.position.set(0, 0.78, 0.13);
			}
			if (action === "carry") {
				root.parent = player;
				root.position.set(0, 0.65, 0.62);
			}
		},
	};
}
