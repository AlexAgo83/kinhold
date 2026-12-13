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

test("a basin lake is drawn like the cold lake, and a tile out of its reach stays dry", () => {
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const materials = stillWaterMaterials(scene);
	const flat = () => 100;
	const basin = { x: 128, y: 128, radius: 60, level: 103 };
	const wet = buildTileWater(scene, materials, 0, 0, 256, flat, undefined, {
		poolDepth: 0.45,
		lakes: [basin],
	});
	expect(wet.meshes.map((mesh) => mesh.name)).toEqual(["cold-lake"]);
	wet.dispose();
	const dry = buildTileWater(scene, materials, 512, 0, 256, flat, undefined, {
		poolDepth: 0.45,
		lakes: [basin],
	});
	expect(dry.meshes).toHaveLength(0);
	engine.dispose();
});

test("a river level over the ground draws river water, and none where the bed is dry", () => {
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const materials = stillWaterMaterials(scene);
	const side = 256 / 8 + 1;
	const river = new Float32Array(side * side * 2).fill(Number.NaN);
	// A channel 3 columns wide along x = 128: water at 99.2 m over a bed at 98 m, and one dry point whose
	// level stands under its ground.
	const ground = (x: number) => (Math.abs(x - 128) <= 8 ? 98 : 100);
	for (let row = 0; row < side; row++)
		for (const column of [15, 16, 17]) {
			const at = (row * side + column) * 2;
			river[at] = row === 0 ? 97 : 99.2;
			river[at + 1] = Math.abs(column - 16) * 8;
		}
	const wet = buildTileWater(
		scene,
		materials,
		0,
		0,
		256,
		ground,
		undefined,
		{ poolDepth: 0.45 },
		river,
	);
	const sheet = wet.meshes.find((mesh) => mesh.name === "river-water");
	expect(sheet?.material).toBe(materials.river);
	const levels = sheet
		?.getVerticesData("position")
		?.filter((_, i) => i % 3 === 1)
		.filter((y) => y > 98);
	// The river stands at its level; the points no water reaches drop just under the ground (100 m less 0.4 m).
	expect(levels?.some((y) => Math.abs(y - 99.2) < 1e-4)).toBe(true);
	expect(Math.max(...(levels ?? []))).toBeCloseTo(99.6, 5);
	// The dry corners of its edge cells carry its level on, flat, under their higher ground: the ground cuts
	// the sheet along its own contour, not along the cells' diagonals (M-2049).
	const positions = sheet?.getVerticesData("position") ?? [];
	expect(positions[(5 * side + 18) * 3 + 1]).toBeCloseTo(99.2, 4);
	expect(positions[(5 * side + 14) * 3 + 1]).toBeCloseTo(99.2, 4);
	// Two columns out no cell of the river reaches: it stays under the ground.
	expect(positions[(5 * side + 19) * 3 + 1]).toBeCloseTo(99.6, 4);
	// The sheet faces the sky, so the sun lights it: its normals point up.
	const normals = sheet?.getVerticesData("normal") ?? [];
	expect(normals[(1 * side + 16) * 3 + 1]).toBeGreaterThan(0.9);
	// The current reads brighter towards the channel's edge: 0.5 on the line, more beside it.
	const uvs = sheet?.getVerticesData("uv") ?? [];
	expect(uvs[(1 * side + 16) * 2]).toBeCloseTo(0.5, 5);
	expect(uvs[(1 * side + 17) * 2]).toBeGreaterThan(0.5);
	wet.dispose();
	const dry = buildTileWater(
		scene,
		materials,
		0,
		0,
		256,
		() => 100,
		undefined,
		{ poolDepth: 0.45 },
		river,
	);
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
	expect(mesh?.material?.alpha).toBeCloseTo(0.5, 5);
	update(13, 16);
	expect(mesh?.isEnabled()).toBe(false);
	engine.dispose();
});
