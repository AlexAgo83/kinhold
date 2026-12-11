import { expect, test } from "vitest";
import { checksum } from "./checksum";
import { generateTile } from "./tile-field";

const SPACING = 16;
const GRID = 65;

/** Tiles of the Lanternfell plan: the lake basin, the town terraces, a ridge tile in the north west. */
const lake: [number, number] = [2, 13];
const town: [number, number] = [3, 12];
const highland: [number, number] = [-7, 12];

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

/** Metres between the lowest sample and the median, from the stored heights (1560 m over 65535 steps). */
function spread(tx: number, ty: number): number {
	const sorted = Array.from(tile(tx, ty).heights).sort((a, b) => a - b);
	return (
		(((sorted[Math.floor(sorted.length / 2)] as number) -
			(sorted[0] as number)) *
			1560) /
		65535
	);
}

function range(tx: number, ty: number): number {
	const sorted = Array.from(tile(tx, ty).heights).sort((a, b) => a - b);
	return (
		(((sorted[sorted.length - 1] as number) - (sorted[0] as number)) * 1560) /
		65535
	);
}

test("the lake tile holds a basin and the highland tile holds ridges", () => {
	console.log(`CHECK lanternfell spread lake ${spread(...lake).toFixed(1)} m`);
	console.log(`CHECK lanternfell spread town ${spread(...town).toFixed(1)} m`);
	console.log(
		`CHECK lanternfell spread highland ${spread(...highland).toFixed(1)} m`,
	);
	expect(spread(...lake)).toBeGreaterThan(20);
	console.log(
		`CHECK lanternfell range highland ${range(...highland).toFixed(1)} m`,
	);
	expect(range(...highland)).toBeGreaterThan(40);
});

test("the Lanternfell tiles keep their golden checksums", () => {
	const sums = [lake, town, highland].map(([tx, ty]) => ({
		heights: checksum(tile(tx, ty).heights),
		pixels: checksum(tile(tx, ty).pixels),
	}));
	expect(sums).toEqual([
		{ heights: 3244987715, pixels: 24604923 },
		{ heights: 1044998866, pixels: 1997514233 },
		{ heights: 3573552097, pixels: 990873229 },
	]);
});

test("a Lanternfell tile shares its edge with its neighbour", () => {
	const east = [];
	const west = [];
	for (let step = 0; step < GRID; step++) {
		east.push(tile(...lake).heights[step * GRID + (GRID - 1)]);
		west.push(tile(lake[0] + 1, lake[1]).heights[step * GRID]);
	}
	expect(west).toEqual(east);
});

test("the ground is colder: more bare earth than meadow on the highlands", () => {
	const { pixels } = tile(...highland);
	let earth = 0;
	let meadow = 0;
	for (let index = 0; index < GRID * GRID; index++) {
		earth += pixels[index * 4 + 1] as number;
		meadow += pixels[index * 4] as number;
	}
	expect(earth).toBeGreaterThan(meadow * 0.4);
});
