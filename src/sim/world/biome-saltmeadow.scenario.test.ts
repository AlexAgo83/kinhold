import { expect, test } from "vitest";
import { saltmeadow } from "./biome-saltmeadow";
import { checksum } from "./checksum";
import { generateTile } from "./tile-field";

const SPACING = 16;
const GRID = 65;

/** Tiles of the Saltmeadow plan: the lagoon by the salt post, a deep pan, an edge towards Thistlewake. */
const lagoon: [number, number] = [14, -3];
const pan: [number, number] = [15, -1];
const edge: [number, number] = [13, -2];

const cache = new Map<string, ReturnType<typeof generateTile>>();
function tile(tx: number, ty: number) {
	const key = `${tx},${ty}`;
	let found = cache.get(key);
	if (!found) {
		found = generateTile(7, tx, ty, SPACING);
		cache.set(key, found);
	}
	return found;
}

/** Metres between the lowest and the highest sample, from the stored heights (1560 m over 65535 steps). */
function range(tx: number, ty: number): number {
	const sorted = Array.from(tile(tx, ty).heights).sort((a, b) => a - b);
	return (
		(((sorted[sorted.length - 1] as number) - (sorted[0] as number)) * 1560) /
		65535
	);
}

/** Metres between the lowest sample and the median. */
function sink(tx: number, ty: number): number {
	const sorted = Array.from(tile(tx, ty).heights).sort((a, b) => a - b);
	return (
		(((sorted[Math.floor(sorted.length / 2)] as number) -
			(sorted[0] as number)) *
			1560) /
		65535
	);
}

test("the lagoon tile holds a hollow, the pan tile is level and the edge tile holds dunes", () => {
	console.log(`CHECK saltmeadow range lagoon ${range(...lagoon).toFixed(2)} m`);
	console.log(`CHECK saltmeadow range pan ${range(...pan).toFixed(2)} m`);
	console.log(`CHECK saltmeadow range edge ${range(...edge).toFixed(2)} m`);
	console.log(`CHECK saltmeadow sink lagoon ${sink(...lagoon).toFixed(2)} m`);
	expect(sink(...lagoon)).toBeGreaterThan(1);
	expect(range(...pan)).toBeLessThan(range(...edge));
	expect(range(...pan)).toBeLessThan(3);
});

test("the Saltmeadow tiles keep their golden checksums", () => {
	const sums = [lagoon, pan, edge].map(([tx, ty]) => ({
		heights: checksum(tile(tx, ty).heights),
		pixels: checksum(tile(tx, ty).pixels),
	}));
	expect(sums).toEqual([
		// Re-pinned by M-2188 (meandering rivers, swaying roads): the lagoon and edge tiles.
		{ heights: 1263891132, pixels: 1546545230 },
		// M-2150 moved the pan tile from (19,-9), now in the sea, to the inland pan (15,-1).
		{ heights: 2024880402, pixels: 2602286714 },
		{ heights: 382763238, pixels: 2784786603 },
	]);
});

test("a pan wears crust in its alpha byte and the pools wear damp edges, the colour weights are untouched", () => {
	const { pixels } = tile(...pan);
	let crust = 0;
	let pool = 0;
	for (let index = 0; index < GRID * GRID; index++) {
		const packed = 255 - (pixels[index * 4 + 3] as number);
		if (packed >> 4) crust++;
		if (packed & 15) pool++;
	}
	console.log(
		`CHECK saltmeadow pan samples crust ${crust} pool ${pool} of ${GRID * GRID}`,
	);
	expect(crust).toBeGreaterThan(GRID * GRID * 0.5);
	expect(pool).toBeGreaterThan(0);
	expect(pool).toBeLessThan(crust);
});

test("a Saltmeadow tile shares its edge with its neighbour", () => {
	const east = [];
	const west = [];
	for (let step = 0; step < GRID; step++) {
		east.push(tile(...pan).heights[step * GRID + (GRID - 1)]);
		west.push(tile(pan[0] + 1, pan[1]).heights[step * GRID]);
	}
	expect(west).toEqual(east);
});

test("the ground is white: more bare earth than meadow on the pans", () => {
	const { pixels } = tile(...pan);
	let earth = 0;
	let meadow = 0;
	for (let index = 0; index < GRID * GRID; index++) {
		earth += pixels[index * 4 + 1] as number;
		meadow += pixels[index * 4] as number;
	}
	expect(earth).toBeGreaterThan(meadow);
});

test("a coarse copy of a Saltmeadow tile holds the very same heights as the finer one at the same positions", () => {
	const fine = generateTile(7, ...pan, 8);
	const coarse = tile(...pan);
	for (let row = 0; row < GRID; row++)
		for (let column = 0; column < GRID; column++)
			expect(coarse.heights[row * GRID + column]).toBe(
				fine.heights[row * 2 * 129 + column * 2],
			);
});

test("at the 2 m spacing of a real tile a pan carries a network of cracks a few centimetres deep", () => {
	// The profile read along 513 samples of a pan row, as the tile generator reads it, without paying a full tile.
	const y = -9 * 1024 + 500;
	const heights: number[] = [];
	for (let column = 0; column < 513; column++) {
		const x = pan[0] * 1024 + column * 2;
		heights.push(saltmeadow.offset(7, x, y, 50, 1, 0));
	}
	let cracks = 0;
	for (let column = 1; column < 512; column++) {
		const around =
			((heights[column - 1] as number) + (heights[column + 1] as number)) / 2;
		if (around - (heights[column] as number) >= 0.026) cracks++;
	}
	console.log(`CHECK saltmeadow crack samples in one row ${cracks} of 511`);
	expect(cracks).toBeGreaterThan(20);
});
