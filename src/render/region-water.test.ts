import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import {
	buildTileWater,
	lakeMist,
	mistShare,
	stillWaterMaterials,
} from "./region-water";

/** The alpha byte of a sample with no crust and a pool share of `pool` 15ths (salt-ground.ts). */
const poolByte = (pool: number) => 255 - pool;

test("a pool hollow and the cold lake each get their own water sheet, and dry ground none", () => {
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const materials = stillWaterMaterials(scene);
	const flat = () => 100;
	const lake = { x: 128, y: 128, radius: 60, level: 104 };
	// West part of the tile is a full pool hollow, the rest dry crust.
	const salt = (x: number) => (x < 100 ? poolByte(15) : poolByte(0));
	const both = buildTileWater(scene, materials, 0, 0, 256, flat, salt, {
		poolDepth: 0.45,
		lake,
	});
	expect(both.meshes.map((mesh) => mesh.name).sort()).toEqual([
		"cold-lake",
		"salt-pools",
	]);
	const lakeMesh = both.meshes.find((mesh) => mesh.name === "cold-lake");
	const heights = lakeMesh
		?.getVerticesData("position")
		?.filter((_, i) => i % 3 === 1);
	// The lake stands at its level; its dry corners drop just under the ground.
	expect(Math.max(...(heights ?? []))).toBeCloseTo(104, 5);
	const pools = both.meshes.find((mesh) => mesh.name === "salt-pools");
	const poolHeights = pools
		?.getVerticesData("position")
		?.filter((_, i) => i % 3 === 1);
	// A full hollow fills to just below its brim: 0.45 m less 0.08 m.
	expect(Math.min(...(poolHeights ?? []).filter((y) => y > 100))).toBeCloseTo(
		100.37,
		5,
	);
	both.dispose();
	const dry = buildTileWater(scene, materials, 512, 0, 256, flat, () => 255, {
		poolDepth: 0.45,
		lake,
	});
	expect(dry.meshes).toHaveLength(0);
	engine.dispose();
});

test("the mist lies on the cold lake at dawn only", () => {
	expect(mistShare(3)).toBe(0);
	expect(mistShare(6.5)).toBe(1);
	expect(mistShare(8)).toBeGreaterThan(0.3);
	expect(mistShare(12)).toBe(0);
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const update = lakeMist(scene, { x: 0, y: 0, radius: 100, level: 50 });
	const mesh = scene.getMeshByName("lake-mist");
	update(6.5, 16);
	expect(mesh?.isEnabled()).toBe(true);
	expect(mesh?.material?.alpha).toBeCloseTo(0.7, 5);
	update(13, 16);
	expect(mesh?.isEnabled()).toBe(false);
	engine.dispose();
});
