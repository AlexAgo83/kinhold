import { beforeAll, expect, test } from "vitest";
import { ravineFieldsOf } from "./biome-ochre";
import { checksum } from "./checksum";
import { followBiome } from "./follow-biome";
import { generateTile, startWaterAt, tileGrid } from "./tile-field";

/** The middle of each ravine field of a seed, where its biome layout puts the Ochre Steps (M-2245). */
const ravineMiddles = (seed: number): [number, number][] =>
	ravineFieldsOf(seed).map((field) => [
		field.reduce((sum, [x]) => sum + x, 0) / field.length,
		field.reduce((sum, [, y]) => sum + y, 0) / field.length,
	]);
/** The 1 km tile holding a point. */
const tileOf = (x: number, y: number): [number, number] => [
	Math.floor(x / 1024),
	Math.floor(y / 1024),
];

/** Coarse copies (8 m spacing, 129 x 129) keep the seam checks well inside the scenario budget. */
const SPACING = 8;
const GRID = 129;

/** The 65 x 65 copy (16 m spacing) the identity and golden checks use. */
const SMALL_SPACING = 16;
const SMALL_GRID = 65;

/**
 * The full 513 x 513 tile of seed 7 at tile 8, 0, built once for the tests that read it. It is pure Thistlewake, so
 * its cost does not move with the biome profiles (a profiled tile costs up to twice as much on a CI runner).
 */
let fullTile: Tile | undefined;
function fixedFullTile(): Tile {
	// Pinned as it was before the generated start area (M-2005), which reaches this tile of Thistlewake.
	fullTile ??= generateTile(7, 8, 0, undefined, { thistleProfile: false });
	return fullTile;
}

/** The river tiles of the swim test, by seed. */
const swimTiles = [
	// Seed 1019014744 at tile 5, 3 is the reported river, where the coarse level rode 5 to 10 m over the water.
	[1019014744, 5, 3],
	[11, 4, 1],
	// The seed's own biome layout (M-2245) moved seed 7's start river off tile 4, 1.
	[7, 5, 2],
] as const;

// The full tile and each swim seed's waterways, places and river beds are built here, outside the tests' budget: a
// CI runner takes about twice the local time, and these tests sat at the 2 s mark.
beforeAll(() => {
	fixedFullTile();
	for (const [seed, tx, ty] of swimTiles)
		startWaterAt(seed, tx * 1024, ty * 1024);
});

/** Golden checksums (FNV-1a) of a fixed 65 x 65 tile: any change of the generator changes them, on any engine. */
const GOLDEN = {
	// Re-pinned by M-2150: this tile reaches the island shore (about a tenth of its samples).
	// Re-pinned by M-2245: the biomes, their places, lake, pan and ravines move with the seed, and the roads and rivers with them.
	heights: 1506828493,
	pixels: 889141657,
};

type Tile = ReturnType<typeof generateTile>;

/** The column of samples at the east or west edge, or the row at the north or south edge. */
function edge(
	tile: Tile,
	side: "east" | "west" | "north" | "south",
	grid: number,
) {
	const heights: number[] = [];
	const pixels: number[] = [];
	for (let step = 0; step < grid; step++) {
		const index =
			side === "east"
				? step * grid + (grid - 1)
				: side === "west"
					? step * grid
					: side === "north"
						? (grid - 1) * grid + step
						: step;
		heights.push(tile.heights[index] as number);
		for (let channel = 0; channel < 4; channel++)
			pixels.push(tile.pixels[index * 4 + channel] as number);
	}
	return { heights, pixels };
}

const origins: [number, number][] = [
	[14, -9], // far east, south of the baked area
	[0, 0], // the corner of the four quadrants of the plan frame
	[-1, 0], // across x = 0
	[-10, -16], // the south west corner of the Broad
	[21, 15], // the north east corner
	[8, -10], // inside the eastern ravine field of the Ochre Steps
	[-4, -11], // inside the western ravine field
	[0, -7], // across the border between the Ochre Steps and Thistlewake
];

/** Each 8 m copy is generated once per file and shared by the seam tests (the generator is deterministic). */
const coarseTiles = new Map<string, Tile>();
function coarseTile(tx: number, ty: number): Tile {
	const key = `${tx},${ty}`;
	let tile = coarseTiles.get(key);
	if (!tile) {
		// Pinned as they were before the biome profiles: the generated start area (M-2005) switched off.
		tile = generateTile(7, tx, ty, SPACING, { thistleProfile: false });
		coarseTiles.set(key, tile);
	}
	return tile;
}

test.each(origins)(
	"neighbouring tiles agree on their shared east and west edge, heights and ground, at tile %i, %i",
	(tx, ty) => {
		const left = edge(coarseTile(tx, ty), "east", GRID);
		const right = edge(coarseTile(tx + 1, ty), "west", GRID);
		expect(right.heights, `heights at tile ${tx}, ${ty}`).toEqual(left.heights);
		expect(right.pixels, `ground at tile ${tx}, ${ty}`).toEqual(left.pixels);
	},
);

test.each(origins)(
	"neighbouring tiles agree on their shared north and south edge, heights and ground, at tile %i, %i",
	(tx, ty) => {
		const top = edge(coarseTile(tx, ty), "north", GRID);
		const bottom = edge(coarseTile(tx, ty + 1), "south", GRID);
		expect(bottom.heights, `heights at tile ${tx}, ${ty}`).toEqual(top.heights);
		expect(bottom.pixels, `ground at tile ${tx}, ${ty}`).toEqual(top.pixels);
	},
);

test("the corner sample of four tiles is the same in all of them", () => {
	const last = GRID - 1;
	const corners = [
		coarseTile(-1, -1).heights[last * GRID + last],
		coarseTile(0, -1).heights[last * GRID],
		coarseTile(-1, 0).heights[last],
		coarseTile(0, 0).heights[0],
	];
	expect(new Set(corners).size).toBe(1);
});

test("a coarse copy of a tile holds the very same heights as the full tile at the same positions", () => {
	const full = fixedFullTile();
	const coarse = generateTile(7, 8, 0, 16, { thistleProfile: false });
	const stride = 8;
	for (let row = 0; row < 65; row++) {
		for (let column = 0; column < 65; column++) {
			expect(coarse.heights[row * 65 + column]).toBe(
				full.heights[row * stride * tileGrid + column * stride],
			);
		}
	}
});

test("a full tile keeps its golden checksum and uses a range of heights", () => {
	const tile = fixedFullTile();
	expect(tile.heights.length).toBe(tileGrid * tileGrid);
	expect(checksum(tile.heights)).toBe(2246023769);
	expect(checksum(tile.pixels)).toBe(2620185029);
	let low = 65535;
	let high = 0;
	for (const value of tile.heights) {
		low = Math.min(low, value);
		high = Math.max(high, value);
	}
	expect(high).toBeGreaterThan(low);
});

test("a coarse copy of a tile has the layout of a tile", () => {
	const tile = generateTile(7, 14, -9, SMALL_SPACING);
	expect(tile.heights.length).toBe(SMALL_GRID * SMALL_GRID);
	expect(tile.pixels.length).toBe(SMALL_GRID * SMALL_GRID * 4);
});

test("the same tile twice, alone or after others, is the same bytes", () => {
	const first = generateTile(7, 14, -9, SMALL_SPACING);
	generateTile(7, -5, 3, SMALL_SPACING);
	generateTile(42, 14, -9, SMALL_SPACING);
	const again = generateTile(7, 14, -9, SMALL_SPACING);
	expect(checksum(again.heights)).toBe(checksum(first.heights));
	expect(checksum(again.pixels)).toBe(checksum(first.pixels));
});

test("a different seed gives a different tile", () => {
	const one = generateTile(7, 14, -9, SMALL_SPACING);
	const other = generateTile(8, 14, -9, SMALL_SPACING);
	expect(checksum(other.heights)).not.toBe(checksum(one.heights));
});

test("the ground weights are three layers that sum to the full byte", () => {
	const { pixels } = generateTile(7, -5, 3, SMALL_SPACING);
	for (let index = 0; index < SMALL_GRID * SMALL_GRID; index++) {
		const red = pixels[index * 4] as number;
		const green = pixels[index * 4 + 1] as number;
		expect(pixels[index * 4 + 2]).toBe(0);
		expect(pixels[index * 4 + 3]).toBe(255);
		expect(Math.abs(red + green - 255)).toBeLessThanOrEqual(1);
	}
});

test("a fixed coarse tile keeps its golden checksums", () => {
	const tile = generateTile(7, 14, -9, SMALL_SPACING);
	expect({
		heights: checksum(tile.heights),
		pixels: checksum(tile.pixels),
	}).toEqual(GOLDEN);
});

test("tiles away from the Ochre Steps are exactly what they were before the biome profiles", () => {
	// Checksums taken from the generator before the profile mechanism existed: a profile adds nothing
	// where its biome has no weight, so Thistlewake keeps its look byte for byte.
	const before: [number, number, number, number][] = [
		// Re-pinned by M-2188: a road crossing the tile now sways.
		// Re-pinned by M-2245: the biomes, their places, lake, pan and ravines move with the seed, and the roads and rivers with them.
		[0, 0, 3901311814, 462877281],
		[-1, 0, 4157328200, 3278995011],
	];
	for (const [tx, ty, heights, pixels] of before) {
		// As they were before the generated start area (M-2005), which reshapes these two Thistlewake tiles.
		const tile = generateTile(7, tx, ty, SMALL_SPACING, {
			thistleProfile: false,
		});
		expect(checksum(tile.heights), `heights at tile ${tx}, ${ty}`).toBe(
			heights,
		);
		expect(checksum(tile.pixels), `ground at tile ${tx}, ${ty}`).toBe(pixels);
	}
});

test("an Ochre Steps ravine tile keeps its golden checksums", () => {
	const [tx, ty] = tileOf(...(ravineMiddles(7)[0] as [number, number]));
	const tile = generateTile(7, tx, ty, SMALL_SPACING);
	expect({
		heights: checksum(tile.heights),
		pixels: checksum(tile.pixels),
	}).toEqual({
		// The middle of seed 7's first ravine field, where the seed's own layout of the biomes puts it (M-2245).
		heights: 972769535,
		pixels: 3618173351,
	});
});

test("ravines cut deep canyons in a ravine field and leave the plateau outside it", () => {
	const spread = (tx: number, ty: number) => {
		const { heights } = generateTile(12, tx, ty, SPACING, {
			thistleProfile: false,
		});
		const sorted = Array.from(heights).sort((a, b) => a - b);
		const lowest = sorted[0] as number;
		const median = sorted[Math.floor(sorted.length / 2)] as number;
		// A stored height covers 1560 m over 65535 steps.
		return ((median - lowest) * 1560) / 65535;
	};
	// Seed 12 lays the Ochre Steps south of the core as the plan did, where the island is wide enough for its mesas
	// (M-2245); a seed that lays them on a narrow coast keeps its ravines but on lower ground.
	for (const [x, y] of ravineMiddles(12))
		expect(spread(...tileOf(x, y))).toBeGreaterThan(40);
	// A mesa plateau of the Ochre Steps between the two fields (the plan's tile 4, -9), where seed 12 puts it.
	expect(spread(...tileOf(...followBiome(12, 4600, -8700)))).toBeLessThan(15);
});

test("the swim surface is the drawn river's level, not the coarse ground's (M-2242)", () => {
	for (const [seed, tx, ty] of swimTiles) {
		const water = generateTile(seed, tx, ty, SPACING).water;
		const side = 1024 / 8 + 1;
		let samples = 0;
		for (let row = 0; row < side; row += 2)
			for (let column = 0; column < side; column += 2) {
				const level = water?.[(row * side + column) * 2] as number;
				if (water === undefined || Number.isNaN(level)) continue;
				const near = startWaterAt(
					seed,
					tx * 1024 + column * 8,
					ty * 1024 + row * 8,
				);
				// On the river's line: away from it the drawn level is held under the nearer banks.
				if (near.distance > 3) continue;
				samples++;
				expect(Math.abs(near.level - level)).toBeLessThan(0.5);
			}
		// Each tile holds its seed's start river (start-river.ts, startDeepWater).
		expect(samples).toBeGreaterThanOrEqual(10);
	}
	expect(startWaterAt(1019014744, 5400, 3470).level).toBeLessThan(84);
});
