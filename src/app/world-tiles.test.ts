import { expect, test } from "vitest";
import {
	checksumColour,
	generatedTiles,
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

test("a window around the baked area leaves the baked tiles out of the generated ones", () => {
	const around = windowTiles({ tx: 4, ty: 0 });
	const generated = generatedTiles(around);
	expect(generated.length).toBeLessThan(around.length);
	expect(generated.some(({ tx }) => tx === 3)).toBe(false);
	expect(generated.some(({ tx }) => tx === 4)).toBe(true);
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

test("a seam is red when the shared edges differ, green when they match, and baked beside a baked tile", () => {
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
	// A tile next to the baked area (tile 4 touches baked tile 3) reports the baked border.
	const next = new Map([[tileKey(1, 4, 0), info(0, 0)]]);
	const border = seamsOf(next, 1, [{ tx: 4, ty: 0 }]);
	expect(border.some(({ state }) => state === "baked")).toBe(true);
});
