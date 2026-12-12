import { expect, test } from "vitest";
import {
	checksumColour,
	hex,
	sameEdge,
	seamsOf,
	type TileInfo,
	tileKey,
	windowTiles,
} from "./world-tiles";

test("the window is the nearest tiles first, clipped to the Broad", () => {
	const tiles = windowTiles({ tx: 14, ty: -9 });
	expect(tiles).toHaveLength(25);
	expect(tiles[0]).toEqual({ tx: 14, ty: -9 });
	const corner = windowTiles({ tx: -10, ty: -16 });
	expect(corner).toHaveLength(9);
	expect(corner.every(({ tx, ty }) => tx >= -10 && ty >= -16)).toBe(true);
});

test("a window over the start square generates its tiles like any other", () => {
	const around = windowTiles({ tx: 4, ty: 0 });
	expect(around.some(({ tx }) => tx === 3)).toBe(true);
	expect(around.some(({ tx }) => tx === 4)).toBe(true);
});

test("the checksum reads as eight hex digits and equal values share a colour", () => {
	expect(hex(255)).toBe("000000ff");
	expect(checksumColour(7, false)).toBe(checksumColour(7, false));
	expect(checksumColour(7, false)).not.toBe(checksumColour(8, false));
});

const edge = (value: number) => ({
	heights: new Uint16Array([value, 2]),
	ground: new Uint8Array(8),
});
const info = (east: number, west: number): TileInfo => ({
	heights: 0,
	ground: 0,
	relief: new Uint16Array(0),
	east: edge(east),
	west: edge(west),
	north: edge(0),
	south: edge(0),
});

test("a seam is red when the shared edges differ, green when they match, and drawn only beside a computed tile", () => {
	expect(sameEdge(edge(1), edge(1))).toBe(true);
	expect(sameEdge(edge(1), edge(2))).toBe(false);
	const infos = new Map<string, TileInfo>([
		[tileKey(1, 10, 0), info(5, 9)],
		[tileKey(1, 11, 0), info(9, 5)],
		[tileKey(1, 12, 0), info(9, 6)],
	]);
	const seams = seamsOf(infos, 1, [
		{ tx: 10, ty: 0 },
		{ tx: 11, ty: 0 },
	]);
	const vertical = (x: number) =>
		seams.find((seam) => seam.from.x === x && seam.to.x === x);
	expect(vertical(11 * 1024)?.state).toBe("same");
	expect(vertical(12 * 1024)?.state).toBe("differs");
	// A tile in the start square has no seam with a neighbour not computed yet.
	const alone = new Map([[tileKey(1, 3, 0), info(0, 0)]]);
	expect(seamsOf(alone, 1, [{ tx: 3, ty: 0 }])).toEqual([]);
});
