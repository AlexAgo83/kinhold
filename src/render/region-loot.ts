import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { ChestAction } from "../sim/field-orders";
import type { MapPoint } from "../sim/point";
import type { Fruit } from "./bush-variation";
import {
	type PlantBox,
	type Project,
	plantAt,
	screenBox,
} from "./field-picking";
import { fordMaterial } from "./ford-pawns";
import { berryBush, herbPatch } from "./region-bush";
import { regionChest } from "./region-chest";

export type LootKind = "chest" | "bag" | "item" | "bush" | "herbs" | "carcass";

type LootPlace = {
	id: string;
	kind: LootKind;
	point: MapPoint;
	/** The item on top of a loose pile, which picks its model. */
	item?: string;
};

/** Loose garments, which have no model of their own off the figure, lie on the ground as a small crate. */
export function groundCrate(scene: Scene, root: TransformNode) {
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

export function groundBag(scene: Scene, root: TransformNode) {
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

/** The figure node each item lies on the ground as, and its turn (glTF axes) to lie flat. */
const groundModels: Readonly<
	Record<string, { node: string; turn?: [number, number, number] }>
> = {
	sword: { node: "item-sword", turn: [0, 0, Math.PI / 2] },
	knife: { node: "item-knife", turn: [0, 0, Math.PI / 2] },
	helmet: { node: "garment-helmet" },
	kettleHelmet: { node: "garment-helmet-hammered" },
	leatherCap: { node: "garment-helmet-leather" },
	mailCoif: { node: "garment-helmet-coif" },
	ironCap: { node: "garment-helmet-skullcap" },
	nasalHelm: { node: "garment-helmet-crest" },
	greatHelm: { node: "garment-helmet-great" },
	skullCrown: { node: "garment-helmet-skull" },
	pack: { node: "item-pack", turn: [Math.PI / 2, 0, 0] },
	rations: { node: "item-rations" },
	bandages: { node: "item-bandages" },
	venison: { node: "item-venison" },
	hide: { node: "item-hide" },
	bone: { node: "item-bone" },
	roundShield: { node: "item-round-shield" },
};

/** A copy of the item's own model from the figure file, resting on the ground; undefined without one. */
export function groundItem(
	root: TransformNode,
	kind: string | undefined,
	figure: readonly TransformNode[],
) {
	const model = groundModels[kind ?? ""];
	const template = model && figure.find(({ name }) => name === model.node);
	if (!model || !template) return undefined;
	// glTF content is right-handed: mirror it as the loader's root does.
	const mirror = new TransformNode(`${root.name}-mirror`, root.getScene());
	mirror.parent = root;
	mirror.scaling.z = -1;
	const copy = template.clone(`${root.name}-${kind}`, mirror);
	if (!copy) return undefined;
	copy.setEnabled(true);
	copy.position.setAll(0);
	copy.rotationQuaternion = null;
	copy.rotation.set(...(model.turn ?? [0, 0, 0]));
	copy.scaling.setAll(1);
	// Rest the lowest point on the ground.
	const { min, max } = mirror.getHierarchyBoundingVectors(true);
	copy.position.y = root.position.y - min.y;
	return new Vector3(0, max.y - min.y, 0);
}

/** Chests, bags and loose items lying in the region, each picked by its own meshes. */
export function regionLootModels(
	scene: Scene,
	places: readonly LootPlace[],
	height: (x: number, y: number) => number,
	player: TransformNode,
	/** The figure file's nodes, whose item models lie on the ground. */
	figure: readonly TransformNode[] = [],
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
				ripe: (_: Fruit) => {},
				dispose: chest.dispose,
				// A carried chest rides on the player: only one lying on the ground is seated.
				seat: () => {
					if (!chest.root.parent)
						chest.root.position.y = height(point.x, point.y);
				},
			};
		}
		if (kind === "bush" || kind === "herbs") {
			const root = new TransformNode(`loot-${id}`, scene);
			root.position.set(point.x, ground, point.y);
			const bush = (kind === "herbs" ? herbPatch : berryBush)(scene, root);
			return {
				// The plants load after the call: ask the tree, not a list taken now.
				picks: (mesh: AbstractMesh) => mesh.isDescendantOf(root),
				centre: () => root.position.add(bush.top),
				// The whole plant as drawn: pointing anywhere on it picks it, not only its thin stems.
				box: () => root.getHierarchyBoundingVectors(true),
				position: () => ({ ...point }),
				act: (_: ChestAction) => {},
				ripe: bush.ripe,
				dispose: () => root.dispose(),
				seat: () => {
					root.position.y = height(point.x, point.y);
				},
			};
		}
		if (kind === "carcass")
			// The slain dog itself lies there; only its marker is added.
			return {
				picks: () => false,
				centre: () =>
					new Vector3(point.x, height(point.x, point.y) + 0.8, point.y),
				position: () => ({ ...point }),
				act: (_: ChestAction) => {},
				ripe: (_: Fruit) => {},
				dispose: () => {},
				seat: () => {},
			};
		const root = new TransformNode(`loot-${id}`, scene);
		root.position.set(point.x, ground, point.y);
		// shortcut: the pile keeps the model of the item it was made with, or a crate for a garment; redraw it when the top item changes if piles grow common.
		const top =
			kind === "bag"
				? groundBag(scene, root)
				: (groundItem(root, item, figure) ?? groundCrate(scene, root));
		const meshes = root.getChildMeshes();
		return {
			picks: (mesh: AbstractMesh) => meshes.includes(mesh),
			centre: () => root.position.add(top),
			position: () => ({ ...point }),
			act: (_: ChestAction) => {},
			ripe: (_: Fruit) => {},
			dispose: () => root.dispose(),
			seat: () => {
				root.position.y = height(point.x, point.y);
			},
		};
	}
	const models = new Map(places.map((place) => [place.id, model(place)]));
	const kinds = new Map(places.map((place) => [place.id, place.kind]));
	// The terrain streams in after the loot is made: seat every piece on the ground as it stands now.
	let frames = 0;
	scene.onBeforeRenderObservable.add(() => {
		if (frames++ % 30 === 0)
			for (const placed of models.values()) placed.seat();
	});
	return {
		ids: () => [...models.keys()],
		pick: (mesh: AbstractMesh) =>
			[...models].find(([, model]) => model.picks(mesh))?.[0],
		picks: (mesh: AbstractMesh) =>
			[...models.values()].some((model) => model.picks(mesh)),
		/** The plant under a screen point, by the box it covers on screen. */
		plantAt(screen: MapPoint, project: Project) {
			const boxes: PlantBox[] = [];
			for (const [id, model] of models) {
				if (!("box" in model) || !model.box) continue;
				const { min, max } = model.box();
				const box = screenBox(id, min, max, project);
				if (box) boxes.push(box);
			}
			return plantAt(screen, boxes);
		},
		centre: (id: string) => models.get(id)?.centre(),
		position: (id: string) => models.get(id)?.position(),
		act: (id: string, action: ChestAction) => models.get(id)?.act(action),
		ripe: (id: string, fruit: Fruit) => models.get(id)?.ripe(fruit),
		kind: (id: string) => kinds.get(id),
		add(place: LootPlace) {
			kinds.set(place.id, place.kind);
			models.get(place.id)?.dispose();
			models.set(place.id, model(place));
		},
		remove(id: string) {
			kinds.delete(id);
			models.get(id)?.dispose();
			models.delete(id);
		},
	};
}
