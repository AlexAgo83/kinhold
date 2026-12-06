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
	/** The item on top of a loose pile, which picks its model. */
	item?: string;
};

/** Loose items without a model of their own lie on the ground as a small crate. */
function groundCrate(scene: Scene, root: TransformNode) {
	const wood = fordMaterial(scene, "crate-wood", "#8a6a43", false);
	const band = fordMaterial(scene, "crate-band", "#4d3a28", false);
	const body = CreateBox(
		"crate-body",
		{ width: 0.34, height: 0.24, depth: 0.28 },
		scene,
	);
	body.parent = root;
	body.position.y = 0.12;
	body.material = wood;
	const strap = CreateBox(
		"crate-band",
		{ width: 0.36, height: 0.05, depth: 0.3 },
		scene,
	);
	strap.parent = root;
	strap.position.y = 0.17;
	strap.material = band;
	return new Vector3(0, 0.24, 0);
}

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
	function model({ id, kind, point, item }: LootPlace) {
		const ground = height(point.x, point.y);
		if (kind === "chest") {
			const chest = regionChest(scene, point, ground, player);
			return {
				picks: chest.picks,
				centre: () => chest.centre,
				position: () => chest.position,
				act: chest.act,
				dispose: chest.dispose,
			};
		}
		const root = new TransformNode(`loot-${id}`, scene);
		root.position.set(point.x, ground, point.y);
		// shortcut: the pile keeps the model of the item it was made with, a sword or a crate; redraw it when the top item changes if piles grow common.
		const top =
			kind === "bag"
				? groundBag(scene, root)
				: item === "sword"
					? groundSword(scene, root)
					: groundCrate(scene, root);
		const meshes = root.getChildMeshes();
		return {
			picks: (mesh: AbstractMesh) => meshes.includes(mesh),
			centre: () => root.position.add(top),
			position: () => ({ ...point }),
			act: (_: ChestAction) => {},
			dispose: () => root.dispose(),
		};
	}
	const models = new Map(places.map((place) => [place.id, model(place)]));
	return {
		ids: () => [...models.keys()],
		pick: (mesh: AbstractMesh) =>
			[...models].find(([, model]) => model.picks(mesh))?.[0],
		picks: (mesh: AbstractMesh) =>
			[...models.values()].some((model) => model.picks(mesh)),
		centre: (id: string) => models.get(id)?.centre(),
		position: (id: string) => models.get(id)?.position(),
		act: (id: string, action: ChestAction) => models.get(id)?.act(action),
		add(place: LootPlace) {
			models.get(place.id)?.dispose();
			models.set(place.id, model(place));
		},
		remove(id: string) {
			models.get(id)?.dispose();
			models.delete(id);
		},
	};
}
