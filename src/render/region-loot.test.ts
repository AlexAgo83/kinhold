import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { regionLootModels } from "./region-loot";

test("loot made before the terrain streams in is seated on the ground once it has", () => {
	const scene = new Scene(new NullEngine());
	let ground = 25;
	const place = { x: 4, y: 6 };
	regionLootModels(
		scene,
		[
			{ id: "a", kind: "item", point: place, item: "meat" },
			{ id: "b", kind: "item", point: place, item: "meat" },
		],
		() => ground,
		new TransformNode("player", scene),
	);
	const roots = () =>
		["loot-a", "loot-b"].map(
			(name) => scene.getTransformNodeByName(name)?.position.y,
		);
	expect(roots()).toEqual([25, 25]);
	ground = 36.5;
	scene.onBeforeRenderObservable.notifyObservers(scene);
	expect(roots()).toEqual([36.5, 36.5]);
});
