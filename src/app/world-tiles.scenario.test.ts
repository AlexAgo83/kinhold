import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { storedRange } from "./world-relief";
import { hex, sameEdge, tileInfo } from "./world-tiles";

// The tiles of seed 7 as the game generates them. The generator's golden test pins tile 8,0 without the
// generated start (tile-field.scenario.test.ts); the studio reads it as the game does, with it (M-2005).
// Re-pinned by M-2049: the grain of the Thistlewake profile on two turned lattices.
// Ground re-pinned by M-2064: Thistlewake's meadow wears to earth at a gentler slope (heights unchanged).
const cache = new Map<string, ReturnType<typeof tileInfo>>();
const tile = (tx: number, ty: number) => {
	const key = `${tx}|${ty}`;
	let known = cache.get(key);
	if (!known) {
		known = tileInfo(7, tx, ty);
		cache.set(key, known);
	}
	return known;
};

// The fixed tile is generated here, once, outside the timed tests: its first build warms the seed's caches (the
// island, the chains, the waterways) and took 2.0 s of a CI runner inside the first test (M-2174). Its north
// neighbour too: with the swell of M-2200 it took 2.05 s of a runner inside its test, and its east neighbour
// with the ground of the sub-biomes (M-2286: 2.2 s).
tile(8, 0);
tile(8, 1);
tile(9, 0);

test("the Checksum layer shows the pinned checksums of the fixed tile", () => {
	const fixed = tile(8, 0);
	expect(fixed.heights).toBe(955839235);
	expect(fixed.ground).toBe(437140000);
	expect(hex(fixed.heights)).toBe("38f8f303");
});

// A full tile costs over a second on a CI runner: each test below generates one new tile at most.
test("the east neighbour agrees on the whole shared edge, heights and ground", () => {
	const fixed = tile(8, 0);
	const next = tile(9, 0);
	expect(fixed.east.heights).toHaveLength(513);
	expect(sameEdge(fixed.east, next.west)).toBe(true);
});

test("the north neighbour agrees on the whole shared edge and a wrong pair does not", () => {
	const fixed = tile(8, 0);
	const above = tile(8, 1);
	expect(sameEdge(fixed.north, above.south)).toBe(true);
	expect(sameEdge(fixed.east, above.west)).toBe(false);
});

test("a coarse tile keeps the edges of the tile it came from", () => {
	const a = tileInfo(7, 14, -9, 16);
	const b = tileInfo(7, 15, -9, 16);
	expect(a.east.heights).toHaveLength(65);
	expect(sameEdge(a.east, b.west)).toBe(true);
});

test("the relief kept for the Tile relief layer is every second sample of the tile", () => {
	const fixed = tile(8, 0);
	expect(fixed.relief).toHaveLength(257 * 257);
	// Its south row, north row and east column are the same ground as the edges the Seams layer keeps.
	for (let index = 0; index < 257; index++) {
		expect(fixed.relief[index]).toBe(fixed.south.heights[index * 2]);
		expect(fixed.relief[256 * 257 + index]).toBe(
			fixed.north.heights[index * 2],
		);
		expect(fixed.relief[index * 257 + 256]).toBe(fixed.east.heights[index * 2]);
	}
});

test("the stored height range the Tile relief layer decodes with is the generator's own", () => {
	// The generator keeps its range private (src/sim is not the studio's to change), so the source is read:
	// a change of the range there fails this test instead of drifting the layer's metres silently.
	const source = readFileSync("src/sim/world/tile-field.ts", "utf8");
	const found =
		/heightRange: HeightRange = \{ min: (-?\d+), max: (-?\d+) \}/.exec(source);
	expect(found).not.toBeNull();
	expect({ min: Number(found?.[1]), max: Number(found?.[2]) }).toEqual(
		storedRange,
	);
});
