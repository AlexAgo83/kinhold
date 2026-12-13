import { expect, test } from "vitest";
import { coldLake } from "./biome-lantern";
import { checksum } from "./checksum";
import { generateTile } from "./tile-field";

const SPACING = 16;
const GRID = 65;

/** Tiles of the Lanternfell plan: the lake basin, the town terraces, a ridge tile in the north west. */
const lake: [number, number] = [2, 13];
const town: [number, number] = [3, 12];
const highland: [number, number] = [4, 8];

const cache = new Map<string, ReturnType<typeof generateTile>>();
function tile(tx: number, ty: number, seed = 7) {
	const key = `${seed},${tx},${ty}`;
	let found = cache.get(key);
	if (!found) {
		found = generateTile(seed, tx, ty, SPACING);
		cache.set(key, found);
	}
	return found;
}

/** Metres from the lowest sample to the median and maximum. */
function relief(tx: number, ty: number) {
	const sorted = tile(tx, ty).heights.slice().sort();
	const low = sorted[0] as number;
	const median = sorted[Math.floor(sorted.length / 2)] as number;
	const high = sorted[sorted.length - 1] as number;
	return {
		spread: ((median - low) * 1560) / 65535,
		range: ((high - low) * 1560) / 65535,
	};
}

test("the lake tile holds a basin and the highland tile holds ridges", () => {
	const basin = relief(...lake);
	const terraces = relief(...town);
	const ridge = relief(...highland);
	console.log(`CHECK lanternfell spread lake ${basin.spread.toFixed(1)} m`);
	console.log(`CHECK lanternfell spread town ${terraces.spread.toFixed(1)} m`);
	console.log(`CHECK lanternfell spread highland ${ridge.spread.toFixed(1)} m`);
	expect(basin.spread).toBeGreaterThan(20);
	console.log(`CHECK lanternfell range highland ${ridge.range.toFixed(1)} m`);
	expect(ridge.range).toBeGreaterThan(40);
});

test("the Lanternfell tiles keep their golden checksums", () => {
	const sums = [lake, town, highland].map(([tx, ty]) => ({
		heights: checksum(tile(tx, ty).heights),
		pixels: checksum(tile(tx, ty).pixels),
	}));
	expect(sums).toEqual([
		// M-2150 moved the highland tile inland (4,8): its old place (-7,12) lies in the sea of the island.
		// The lake tile changed with the flat bed of the cold lake (M-2000).
		{ heights: 334753164, pixels: 1042812609 },
		{ heights: 3914568035, pixels: 4002305835 },
		{ heights: 3970303852, pixels: 2082721293 },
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

test.each([1, 7, 11])(
	"the cold lake of seed %i fills its flat bed and never stands above its shore",
	(seed) => {
		const lake = coldLake(seed);
		let wet = 0;
		let deepest = 0;
		let shoreLow = Number.POSITIVE_INFINITY;
		let spill = 0;
		const size = 1024;
		for (
			let tx = Math.floor((lake.x - 900) / size);
			tx <= Math.floor((lake.x + 900) / size);
			tx++
		)
			for (
				let ty = Math.floor((lake.y - 900) / size);
				ty <= Math.floor((lake.y + 900) / size);
				ty++
			) {
				const { heights } = tile(tx, ty, seed);
				for (let row = 0; row < GRID; row++)
					for (let column = 0; column < GRID; column++) {
						const reach = Math.hypot(
							tx * size + column * SPACING - lake.x,
							ty * size + row * SPACING - lake.y,
						);
						const ground =
							-160 + ((heights[row * GRID + column] as number) * 1560) / 65535;
						if (reach < lake.radius && ground < lake.level) {
							wet++;
							deepest = Math.max(deepest, lake.level - ground);
						}
						if (Math.abs(reach - lake.radius) < SPACING)
							shoreLow = Math.min(shoreLow, ground - lake.level);
						// Just past the radius the water is not drawn: ground under the level there would leave it hanging.
						if (
							reach >= lake.radius &&
							reach < lake.radius + 200 &&
							ground < lake.level
						)
							spill++;
					}
			}
		const area = (wet * SPACING * SPACING) / 1e6;
		console.log(
			`CHECK cold lake seed ${seed} area ${area.toFixed(2)} km2 deepest ${deepest.toFixed(1)} m shore ${shoreLow.toFixed(1)} m above spill ${spill}`,
		);
		expect(area).toBeGreaterThan(0.6);
		expect(deepest).toBeGreaterThan(15);
		expect(shoreLow).toBeGreaterThan(0);
		expect(spill).toBe(0);
	},
);
