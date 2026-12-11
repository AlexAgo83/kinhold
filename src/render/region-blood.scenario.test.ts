import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { regionBlood } from "./region-blood";

const day = 480_000;

// Eighty-four sprays and stains make about two hundred meshes: the mesh creation is the cost, about
// thirty milliseconds, too much for a unit test on a loaded runner.
test("reuses meshes under a sustained fight and expires the spray on a time jump", () => {
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const blood = regionBlood(scene, () => 0);
	for (let index = 0; index < 84; index++) {
		const at = { x: index * 2, y: 0 };
		blood.spray(at, 1);
		blood.stain(at, 0.9, day);
	}
	expect(scene.meshes.filter(({ name }) => name === "blood-drop")).toHaveLength(
		24,
	);
	expect(
		scene.meshes.filter(({ name }) => name === "blood-stain"),
	).toHaveLength(80);
	expect(scene.materials.filter(({ name }) => name === "blood")).toHaveLength(
		1,
	);
	blood.frame(1000, false);
	expect(
		scene.meshes.some((mesh) => mesh.name === "blood-drop" && mesh.isEnabled()),
	).toBe(false);
	scene.dispose();
	engine.dispose();
});
