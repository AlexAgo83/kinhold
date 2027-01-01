import { beforeAll, expect, test } from "vitest";
import { coldLake } from "./biome-lantern";
import { checksum } from "./checksum";
import { followBiome } from "./follow-biome";
import { waterways } from "./polylines";
import { coldLakeOf, placesOf } from "./seed-places";
import { generateTile } from "./tile-field";

const SPACING = 16;
const GRID = 65;

/** The 1 km tile holding a point. */
const tileOf = ([x, y]: readonly [number, number]): [number, number] => [
	Math.floor(x / 1024),
	Math.floor(y / 1024),
];

/**
 * Tiles of Lanternfell for seed 7: the lake basin, the town terraces and a ridge tile, the plan's tiles 2, 13, 3, 12
 * and 4, 8 where the seed's layout puts them (M-2245).
 */
const lantern = placesOf(7).find((place) => place.id === "lanternfell");
const [lakeX, lakeY] = coldLakeOf(7);
// The plan's lake (2048, 13825) lies on the west edge of its tile 2, 13: the tile is framed the same way.
const lake = tileOf([lakeX + 512, lakeY]);
const town = tileOf(lantern ? [lantern.x, lantern.y] : [3062, 12288]);
const highland = tileOf(followBiome(7, 4 * 1024 + 512, 8 * 1024 + 512));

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
		// Re-pinned by M-2245: the biomes, their places, lake, pan and ravines move with the seed, and the roads and rivers with them.
		{ heights: 2610887241, pixels: 2894197369 },
		{ heights: 3323178599, pixels: 1164341223 },
		{ heights: 325347581, pixels: 1368833291 },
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

// Built once per seed outside the timed tests: the seed's layout of the biomes, where it puts the places and the
// lake, the rivers routed round them (M-2245), and what the seed's first tile prepares.
beforeAll(() => {
	for (const seed of [1, 7, 11]) {
		const { x, y } = coldLake(seed);
		waterways(seed);
		tile(...tileOf([x, y]), seed);
	}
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
