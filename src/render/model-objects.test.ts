import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { beforeAll, expect, test, vi } from "vitest";
import { objectModels } from "./model-manifest";
import { loadObject } from "./model-objects";

// The plant files load over HTTP in the game; here each plant is a hidden box, as loadParts leaves its sources.
vi.mock("./ford-flora", () => ({
	loadParts: async (scene: Scene, id: string) => {
		const part = CreateBox(id, { size: 0.5 }, scene);
		part.isVisible = false;
		return [part];
	},
}));

let scene: Scene;
let figure: TransformNode[];
beforeAll(() => {
	scene = new Scene(new NullEngine());
	// A stand-in figure file: one node per carried item, as man-average-outfit.glb names them.
	figure = [
		"item-sword",
		"item-knife",
		"garment-helmet",
		"item-pack",
		"item-rations",
		"item-bandages",
		"item-venison",
		"item-hide",
		"item-bone",
	].map((name) => {
		const node = new TransformNode(name, scene);
		CreateBox(`${name}-mesh`, { size: 0.1 }, scene).parent = node;
		node.setEnabled(false);
		return node;
	});
});

test("the objects tab lists every object the game lays down or carries", () => {
	expect(objectModels.map(({ id }) => id)).toEqual([
		"object-sword",
		"object-knife",
		"object-helmet",
		"object-pack",
		"object-rations",
		"object-bandages",
		"object-venison",
		"object-hide",
		"object-bone",
		"object-round-shield",
		"object-meat",
		"object-cooked-meat",
		"object-chest",
		"object-bag",
		"object-crate",
		"object-berry-bush",
		"object-herb-patch",
	]);
	for (const { category } of objectModels) expect(category).toBe("objects");
	// Only the meats lack a model of their own.
	expect(
		objectModels.filter((model) => "fallback" in model).map(({ id }) => id),
	).toEqual(["object-meat", "object-cooked-meat"]);
});

test.each(objectModels.map(({ id }) => id))(
	"%s is drawn by the region's own code into a container",
	async (id) => {
		const before = scene.meshes.length;
		const container = await loadObject(scene, id, async () => figure);
		// Everything the build made left the scene for the container.
		expect(scene.meshes.length).toBe(before);
		expect(container.meshes.length).toBeGreaterThan(0);
		expect(container.rootNodes.map(({ name }) => name)).toEqual([id]);
		const names = container.meshes.map(({ name }) => name);
		const sword = names.some((name) => name.endsWith("item-sword-mesh"));
		if (id === "object-sword") expect(sword).toBe(true);
		if (id === "object-meat") expect(names).toContain("crate-body");
		if (id === "object-chest") expect(names).toContain("chest-lid");
		container.dispose();
	},
);
