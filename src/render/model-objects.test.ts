import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { beforeAll, expect, test } from "vitest";
import english from "../ui/catalogs/en.json";
import french from "../ui/catalogs/fr.json";
import { objectModels } from "./model-manifest";
import { loadObject } from "./model-objects";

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
	].map((name) => {
		const node = new TransformNode(name, scene);
		CreateBox(`${name}-mesh`, { size: 0.1 }, scene).parent = node;
		node.setEnabled(false);
		return node;
	});
});

test("the objects tab lists every object the game lays down or carries, labelled in both languages", () => {
	expect(objectModels.map(({ id }) => id)).toEqual([
		"object-sword",
		"object-knife",
		"object-helmet",
		"object-pack",
		"object-rations",
		"object-bandages",
		"object-meat",
		"object-cooked-meat",
		"object-chest",
		"object-bag",
		"object-crate",
		"object-berry-bush",
		"object-herb-patch",
	]);
	for (const { id, category } of objectModels) {
		expect(category).toBe("objects");
		expect(english).toHaveProperty(`model_${id}`);
		expect(french).toHaveProperty(`model_${id}`);
	}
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
		const names = container.meshes.map(({ name }) => name);
		const sword = names.some((name) => name.endsWith("item-sword-mesh"));
		if (id === "object-sword") expect(sword).toBe(true);
		if (id === "object-meat") expect(names).toContain("crate-body");
		if (id === "object-chest") expect(names).toContain("chest-lid");
		container.dispose();
	},
);
