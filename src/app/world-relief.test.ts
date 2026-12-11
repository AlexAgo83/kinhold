import { expect, test } from "vitest";
import { shadeTile, windowRange } from "./world-relief";
import { type TileInfo, tileKey } from "./world-tiles";

const edge = { heights: new Uint16Array(0), ground: new Uint8Array(0) };
const tile = (relief: number[]): TileInfo => ({
	heights: 0,
	ground: 0,
	relief: new Uint16Array(relief),
	west: edge,
	east: edge,
	south: edge,
	north: edge,
});

test("the window range is the lowest and highest ground of the computed tiles only", () => {
	// Stored heights run from -160 m (0) to 1400 m (65535).
	const infos = new Map([
		[tileKey(1, 0, 0), tile([0, 100, 200, 300])],
		[tileKey(1, 1, 0), tile([65535, 5, 5, 5])],
		[tileKey(2, 2, 0), tile([30000, 30000, 30000, 30000])],
	]);
	const tiles = [
		{ tx: 0, ty: 0 },
		{ tx: 1, ty: 0 },
		{ tx: 2, ty: 0 },
	];
	expect(windowRange(infos, 1, tiles)).toEqual({ min: -160, max: 1400 });
	expect(windowRange(infos, 1, [{ tx: 0, ty: 0 }])?.max).toBeCloseTo(
		-160 + (300 / 65535) * 1560,
		6,
	);
	expect(windowRange(infos, 3, tiles)).toBeUndefined();
});

test("the tint follows the window: the same hollow is darker in a window it is the floor of", () => {
	const flat = tile([1000, 1000, 1000, 1000]);
	const low = shadeTile(flat, { min: -160, max: -140 }, false);
	const high = shadeTile(flat, { min: -300, max: 400 }, false);
	expect(low.size).toBe(2);
	expect(low.pixels).toHaveLength(2 * 2 * 4);
	expect(Array.from(low.pixels.slice(0, 4))).not.toEqual(
		Array.from(high.pixels.slice(0, 4)),
	);
	// The dusk theme is darker than the parchment one.
	const dusk = shadeTile(flat, { min: -300, max: 400 }, true);
	expect(dusk.pixels[0] as number).toBeLessThan(high.pixels[0] as number);
});
