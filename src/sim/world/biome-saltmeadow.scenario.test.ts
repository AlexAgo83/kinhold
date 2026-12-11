import { expect, test } from "vitest";
import { checksum } from "./checksum";
import { generateTile } from "./tile-field";

const SPACING = 16;
const GRID = 65;

/** Tiles of the Saltmeadow plan: the lagoon by the salt post, a deep pan, an edge towards Thistlewake. */
const lagoon: [number, number] = [14, -3];
const pan: [number, number] = [19, -9];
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

/** Metres between the lowest and the highest sample, from the stored heights (560 m over 65535 steps). */
function range(tx: number, ty: number): number {
	const sorted = Array.from(tile(tx, ty).heights).sort((a, b) => a - b);
	return (
		(((sorted[sorted.length - 1] as number) - (sorted[0] as number)) * 560) /
		65535
	);
}

/** Metres between the lowest sample and the median. */
function sink(tx: number, ty: number): number {
	const sorted = Array.from(tile(tx, ty).heights).sort((a, b) => a - b);
	return (
		(((sorted[Math.floor(sorted.length / 2)] as number) -
			(sorted[0] as number)) *
			560) /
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
		{ heights: 1077818740, pixels: 448074943 },
		{ heights: 3120115758, pixels: 4201353837 },
		{ heights: 688963314, pixels: 4065452359 },
	]);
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

test("at the full 2 m spacing a pan carries a network of cracks a few centimetres deep", () => {
	const full = generateTile(7, ...pan, 2);
	const grid = 513;
	let cracks = 0;
	for (let row = 0; row < grid; row += 4)
		for (let column = 1; column < grid - 1; column++) {
			const at = row * grid + column;
			const around =
				((full.heights[at - 1] as number) + (full.heights[at + 1] as number)) /
				2;
			// Three steps of 560 m over 65535, about 2.6 cm, below the line through the neighbours.
			if (around - (full.heights[at] as number) >= 3) cracks++;
		}
	console.log(`CHECK saltmeadow crack samples ${cracks}`);
	expect(cracks).toBeGreaterThan(500);
});
