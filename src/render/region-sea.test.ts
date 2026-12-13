import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { buildSea } from "./region-sea";

test("the sea is one flat sheet at its level that reaches far past the plan", () => {
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const mesh = buildSea(scene, -40, { x: 6144, z: 0, reach: 90000 });
	const positions = mesh.getVerticesData("position") ?? [];
	const heights = positions.filter((_, at) => at % 3 === 1);
	expect(heights).toEqual([-40, -40, -40, -40]);
	const xs = positions.filter((_, at) => at % 3 === 0);
	expect(Math.min(...xs)).toBeLessThan(-80000);
	expect(Math.max(...xs)).toBeGreaterThan(90000);
	expect(mesh.isPickable).toBe(false);
	engine.dispose();
});
