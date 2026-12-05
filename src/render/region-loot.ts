import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { ChestAction } from "../sim/field-orders";
import type { MapPoint } from "../sim/point";
import { fordMaterial } from "./ford-pawns";
import { regionChest } from "./region-chest";

type LootPlace = {
	id: string;
	kind: "chest" | "bag" | "item";
	point: MapPoint;
};

function groundBag(scene: Scene, root: TransformNode) {
	const cloth = fordMaterial(scene, "bag-cloth", "#9b8259", false);
	const body = CreateSphere("bag-body", { diameter: 1, segments: 8 }, scene);
	body.parent = root;
	body.scaling.set(0.5, 0.36, 0.4);
	body.position.y = 0.17;
	body.material = cloth;
	const neck = CreateBox(
		"bag-neck",
		{ width: 0.14, height: 0.12, depth: 0.12 },
		scene,
	);
	neck.parent = root;
	neck.position.y = 0.38;
	neck.material = cloth;
	return new Vector3(0, 0.2, 0);
}

function groundSword(scene: Scene, root: TransformNode) {
	const steel = fordMaterial(scene, "sword-steel", "#c9c2b0", false);
	const grip = fordMaterial(scene, "sword-grip", "#4d3a28", false);
	root.rotation.y = 0.6;
	const blade = CreateBox(
		"sword-blade",
		{ width: 0.06, height: 0.02, depth: 0.74 },
		scene,
	);
	blade.parent = root;
	blade.position.set(0, 0.03, 0.1);
	blade.material = steel;
	const guard = CreateBox(
		"sword-guard",
		{ width: 0.22, height: 0.03, depth: 0.04 },
		scene,
	);
	guard.parent = root;
	guard.position.set(0, 0.03, -0.29);
	guard.material = grip;
	const hilt = CreateBox(
		"sword-hilt",
		{ width: 0.04, height: 0.04, depth: 0.18 },
		scene,
	);
	hilt.parent = root;
	hilt.position.set(0, 0.03, -0.4);
	hilt.material = grip;
	return new Vector3(0, 0.03, 0);
}

/** Chests, bags and loose items lying in the region, each picked by its own meshes. */
export function regionLootModels(
	scene: Scene,
	places: readonly LootPlace[],
	height: (x: number, y: number) => number,
	player: TransformNode,
) {
	const models = new Map(
		places.map(({ id, kind, point }) => {
			const ground = height(point.x, point.y);
			if (kind === "chest") {
				const chest = regionChest(scene, point, ground, player);
				return [
					id,
					{
						picks: chest.picks,
						centre: () => chest.centre,
						position: () => chest.position,
						act: chest.act,
						dispose: chest.dispose,
					},
				] as const;
			}
			const root = new TransformNode(`loot-${id}`, scene);
			root.position.set(point.x, ground, point.y);
			// shortcut: every loose item is drawn as a sword, the only one placed so far; key the model on the item kind when more are added.
			const top =
				kind === "bag" ? groundBag(scene, root) : groundSword(scene, root);
			const meshes = root.getChildMeshes();
			return [
				id,
				{
					picks: (mesh: AbstractMesh) => meshes.includes(mesh),
					centre: () => root.position.add(top),
					position: () => ({ ...point }),
					act: (_: ChestAction) => {},
					dispose: () => root.dispose(),
				},
			] as const;
		}),
	);
	return {
		ids: () => [...models.keys()],
		pick: (mesh: AbstractMesh) =>
			[...models].find(([, model]) => model.picks(mesh))?.[0],
		picks: (mesh: AbstractMesh) =>
			[...models.values()].some((model) => model.picks(mesh)),
		centre: (id: string) => models.get(id)?.centre(),
		position: (id: string) => models.get(id)?.position(),
		act: (id: string, action: ChestAction) => models.get(id)?.act(action),
		remove(id: string) {
			models.get(id)?.dispose();
			models.delete(id);
		},
	};
}
