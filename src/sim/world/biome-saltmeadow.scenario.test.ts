import { expect, test } from "vitest";
import { saltmeadow } from "./biome-saltmeadow";
import { checksum } from "./checksum";
import { placesOf } from "./seed-places";
import { generateTile } from "./tile-field";

/** The salt post where seed 7's biome layout puts it (M-2245), and a point of the plan moved with it. */
const seed = 7;
const post = placesOf(seed).find((place) => place.id === "salt-post") ?? {
	x: 14336,
	y: -2575,
};
const nearPost = (x: number, y: number): [number, number] => [
	post.x + x - 14336,
	post.y + y + 2575,
];

const SPACING = 16;
const GRID = 65;

/** Tiles of the Saltmeadow plan: the lagoon by the salt post, a deep pan, an edge towards Thistlewake. */
const tileNear = (x: number, y: number): [number, number] => {
	const [px, py] = nearPost(x, y);
	return [Math.floor(px / 1024), Math.floor(py / 1024)];
};
const lagoon = tileNear(14 * 1024 + 512, -3 * 1024 + 512);
const pan = tileNear(15 * 1024 + 512, -1 * 1024 + 512);
const edge = tileNear(13 * 1024 + 512, -2 * 1024 + 512);

const cache = new Map<string, ReturnType<typeof generateTile>>();
function tile(tx: number, ty: number) {
	const key = `${tx},${ty}`;
	let found = cache.get(key);
	if (!found) {
		found = generateTile(seed, tx, ty, SPACING);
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
	// The plan's pan tile lay on flat ground; seed 7's own layout (M-2245) lays Saltmeadow on rolling ground, where
	// the pan follows the coarse slope across the tile: it stays well under the dunes, not under 3 m.
	expect(range(...pan)).toBeLessThan(6);
});

test("the Saltmeadow tiles keep their golden checksums", () => {
	const sums = [lagoon, pan, edge].map(([tx, ty]) => ({
		heights: checksum(tile(tx, ty).heights),
		pixels: checksum(tile(tx, ty).pixels),
	}));
	expect(sums).toEqual([
		// Re-pinned by M-2210 (road beds on the smooth ground): the lagoon and edge tiles.
		// Re-pinned by M-2245: the biomes, their places, lake, pan and ravines move with the seed, and the roads and rivers with them.
		{ heights: 3739341155, pixels: 496605069 },
		// M-2150 moved the pan tile from (19,-9), now in the sea, to the inland pan (15,-1).
		{ heights: 2833430122, pixels: 2893143112 },
		{ heights: 1574567162, pixels: 3230397091 },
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
	const fine = generateTile(seed, ...pan, 8);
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
