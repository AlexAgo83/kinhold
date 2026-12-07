import { AssetContainer } from "@babylonjs/core/assetContainer.js";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import type { ModelId, ObjectBuild } from "./model-manifest";
import { objectModels } from "./model-manifest";
import { berryBush, herbPatch } from "./region-bush";
import { regionChest } from "./region-chest";
import { groundBag, groundCrate, groundItem } from "./region-loot";

type FigureNodes = readonly TransformNode[];

/** Whether the id names an object the studio draws with the region's own code. */
export const isObjectModel = (id: string) =>
	objectModels.some((model) => model.id === id);

/** Draws one object under `root`, exactly as the region lays it on the ground. */
async function build(
	scene: Scene,
	root: TransformNode,
	how: ObjectBuild,
	figure: FigureNodes,
) {
	if ("item" in how) {
		if (!groundItem(root, how.item, figure)) groundCrate(scene, root);
		return;
	}
	if (how.builder === "chest") {
		const player = new TransformNode("object-chest-opener", scene);
		player.parent = root;
		regionChest(scene, { x: 0, y: 0 }, 0, player).root.parent = root;
		return;
	}
	if (how.builder === "berryBush" || how.builder === "herbPatch") {
		// The plants load from their files: wait for them before taking the scene's new meshes.
		await (how.builder === "berryBush" ? berryBush : herbPatch)(scene, root)
			.ready;
		return;
	}
	(how.builder === "crate" ? groundCrate : groundBag)(scene, root);
}

/**
 * The object as an asset container, so the studio shows and disposes it as it does a model file.
 * Only what the build adds goes in the container: the figure file's materials stay with the figure.
 */
export async function loadObject(
	scene: Scene,
	id: ModelId,
	figure: () => Promise<FigureNodes>,
) {
	const entry = objectModels.find((model) => model.id === id);
	if (!entry) throw new Error(`Missing object: ${id}`);
	const nodes = "item" in entry.build ? await figure() : [];
	const before = {
		meshes: new Set(scene.meshes),
		nodes: new Set(scene.transformNodes),
		materials: new Set(scene.materials),
	};
	const root = new TransformNode(id, scene);
	await build(scene, root, entry.build, nodes);
	const container = new AssetContainer(scene);
	// The studio hangs a file's root nodes under its own root to frame them.
	container.rootNodes.push(root);
	for (const mesh of scene.meshes.filter((mesh) => !before.meshes.has(mesh)))
		container.meshes.push(mesh);
	for (const node of scene.transformNodes.filter(
		(node) => !before.nodes.has(node),
	))
		container.transformNodes.push(node);
	for (const material of scene.materials.filter(
		(material) => !before.materials.has(material),
	))
		container.materials.push(material);
	container.removeAllFromScene();
	return container;
}

let measuring: Promise<Scene> | undefined;
/** Triangles of an object, counted on a scene that never draws. */
export async function objectSummary(
	id: ModelId,
	figure: (scene: Scene) => Promise<FigureNodes>,
) {
	measuring ??= Promise.resolve(new Scene(new NullEngine()));
	const scene = await measuring;
	const container = await loadObject(scene, id, () => figure(scene));
	// Only what is drawn: a plant's hidden source mesh, cloned for each copy, never is.
	const triangles = container.meshes.reduce(
		(sum, mesh) =>
			sum +
			(mesh instanceof Mesh && mesh.isVisible ? mesh.getTotalIndices() / 3 : 0),
		0,
	);
	container.dispose();
	return { bytes: 0, triangles, animations: 0 };
}
