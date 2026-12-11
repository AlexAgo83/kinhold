import { expect, test } from "vitest";
import { hex, sameEdge, tileInfo } from "./world-tiles";

// The tiles of seed 7 the generator's own golden test pins: the studio must read the same checksums.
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

test("the Checksum layer shows the pinned checksums of the fixed tile", () => {
	const fixed = tile(14, -9);
	expect(fixed.heights).toBe(2173730016);
	expect(fixed.ground).toBe(4279987813);
	expect(hex(fixed.heights)).toBe("81907ce0");
});

// A full tile costs over a second on a CI runner: each test below generates one new tile at most.
test("the east neighbour agrees on the whole shared edge, heights and ground", () => {
	const fixed = tile(14, -9);
	const next = tile(15, -9);
	expect(fixed.east.heights).toHaveLength(513);
	expect(sameEdge(fixed.east, next.west)).toBe(true);
});

test("the north neighbour agrees on the whole shared edge and a wrong pair does not", () => {
	const fixed = tile(14, -9);
	const above = tile(14, -8);
	expect(sameEdge(fixed.north, above.south)).toBe(true);
	expect(sameEdge(fixed.east, above.west)).toBe(false);
});

test("a coarse tile keeps the edges of the tile it came from", () => {
	const a = tileInfo(7, 14, -9, 16);
	const b = tileInfo(7, 15, -9, 16);
	expect(a.east.heights).toHaveLength(65);
	expect(sameEdge(a.east, b.west)).toBe(true);
});
