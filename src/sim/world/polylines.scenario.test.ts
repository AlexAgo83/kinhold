import { expect, test } from "vitest";
import { checksum } from "./checksum";
import { generateTile } from "./tile-field";

/** Coarse copies (8 m spacing, 129 x 129) keep these tests well inside the scenario budget. */
const SPACING = 8;
const GRID = 129;
const SEED = 7;

const tiles = new Map<string, ReturnType<typeof generateTile>>();
function tile(tx: number, ty: number) {
	const key = `${tx},${ty}`;
	let built = tiles.get(key);
	if (!built) {
		// The pinned tiles of the plan's waterways, as they were before the generated start area (M-2005).
		built = generateTile(SEED, tx, ty, SPACING, { thistleProfile: false });
		tiles.set(key, built);
	}
	return built;
}

/** The first tile in a window whose ground has a pebble bed (blue) or a worn road (green over its lean). */
function findPebbles(window: [number, number, number, number]) {
	const [fromX, toX, fromY, toY] = window;
	for (let ty = fromY; ty <= toY; ty++)
		for (let tx = fromX; tx <= toX; tx++) {
			const { pixels } = tile(tx, ty);
			for (let index = 0; index < GRID * GRID; index++)
				// A river bed, not the edge of one nor scree (ground-rock.ts shares the pebble layer).
				if ((pixels[index * 4 + 2] as number) > 200) return { tx, ty };
		}
	return undefined;
}

test("the Great river lays pebbles north of the ford", () => {
	expect(findPebbles([-1, 4, 5, 12])).toBeDefined();
});

test("the eastern tributary lays pebbles", () => {
	expect(findPebbles([3, 10, 1, 8])).toBeDefined();
});

test("the ground weights still sum to the full byte on a tile with a river", () => {
	const found = findPebbles([-1, 4, 5, 12]) as { tx: number; ty: number };
	const { pixels } = tile(found.tx, found.ty);
	for (let index = 0; index < GRID * GRID; index++) {
		const sum =
			(pixels[index * 4] as number) +
			(pixels[index * 4 + 1] as number) +
			(pixels[index * 4 + 2] as number);
		expect(Math.abs(sum - 255)).toBeLessThanOrEqual(1);
	}
});

test("the river bed is lower than the ground on its banks", () => {
	const found = findPebbles([-1, 4, 5, 12]) as { tx: number; ty: number };
	const { heights, pixels } = tile(found.tx, found.ty);
	let bed = Number.POSITIVE_INFINITY;
	let bank = Number.NEGATIVE_INFINITY;
	for (let index = 0; index < GRID * GRID; index++) {
		const height = heights[index] as number;
		if ((pixels[index * 4 + 2] as number) > 200) bed = Math.min(bed, height);
		else if ((pixels[index * 4 + 2] as number) === 0)
			bank = Math.max(bank, height);
	}
	expect(bed).toBeLessThan(bank);
});

test("neighbouring tiles agree across the river, heights and ground", () => {
	const found = findPebbles([-1, 4, 5, 12]) as { tx: number; ty: number };
	for (const [dx, dy] of [
		[1, 0],
		[0, 1],
	] as const) {
		const here = tile(found.tx, found.ty);
		const there = tile(found.tx + dx, found.ty + dy);
		for (let step = 0; step < GRID; step++) {
			const a = dx === 1 ? step * GRID + (GRID - 1) : (GRID - 1) * GRID + step;
			const b = dx === 1 ? step * GRID : step;
			expect(there.heights[b]).toBe(here.heights[a]);
			for (let channel = 0; channel < 4; channel++)
				expect(there.pixels[b * 4 + channel]).toBe(
					here.pixels[a * 4 + channel],
				);
		}
	}
});

test("the Long Road wears a strip of bare earth across its tiles", () => {
	// Tiles on the Long Road across the east of Thistlewake, around (5200, -1500) in the plan frame (Saltmeadow ground
	// hides the strip, so the east is left out). At 16 m a road crossing a tile lies on 27 to 46 samples and
	// wears about as many; elsewhere no sample is that bare. Since the bed follows the smooth ground instead of
	// being levelled flat (M-2210), a little less of it is bare: 37 to 61 samples per crossed tile.
	let worn = 0;
	for (let ty = -2; ty <= -1; ty++)
		for (let tx = 4; tx <= 7; tx++) {
			const { pixels } = generateTile(SEED, tx, ty, 16);
			let bare = 0;
			for (let index = 0; index < 65 * 65; index++)
				if ((pixels[index * 4 + 1] as number) >= 250) bare++;
			if (bare >= 30) worn++;
		}
	expect(worn).toBeGreaterThanOrEqual(4);
});

test("seams hold across the Long Road and its neighbour tiles", () => {
	for (const [tx, ty] of [
		[8, -2],
		[9, -2],
		[9, -3],
	] as const) {
		const here = tile(tx, ty);
		const east = tile(tx + 1, ty);
		const north = tile(tx, ty + 1);
		for (let step = 0; step < GRID; step++) {
			expect(east.heights[step * GRID]).toBe(
				here.heights[step * GRID + GRID - 1],
			);
			expect(north.heights[step]).toBe(here.heights[(GRID - 1) * GRID + step]);
		}
	}
});

test("a pinned tile on the river keeps its checksums on every engine", () => {
	const built = generateTile(SEED, 2, 5, 16, { thistleProfile: false });
	expect(checksum(built.heights)).toBe(PINNED_RIVER.heights);
	expect(checksum(built.pixels)).toBe(PINNED_RIVER.pixels);
});

// Re-pinned by M-2188: the river meanders through the tile.
// Re-pinned by M-2191: the Great river is routed into the start square, which moves it here.
// Re-pinned by M-2245: the biomes, their places, lake, pan and ravines move with the seed, and the roads and rivers with them.
const PINNED_RIVER = { heights: 3243421744, pixels: 448772326 };
