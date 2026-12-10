import { expect, test } from "vitest";
import { checksum } from "./checksum";
import { generateTile, tileGrid } from "./tile-field";

/** Coarse copies (8 m spacing, 129 x 129) keep the seam checks well inside the scenario budget. */
const SPACING = 8;
const GRID = 129;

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
];

test("neighbouring tiles agree on their shared east and west edge, heights and ground", () => {
	for (const [tx, ty] of origins) {
		const west = generateTile(7, tx, ty, SPACING);
		const east = generateTile(7, tx + 1, ty, SPACING);
		const left = edge(west, "east", GRID);
		const right = edge(east, "west", GRID);
		expect(right.heights, `heights at tile ${tx}, ${ty}`).toEqual(left.heights);
		expect(right.pixels, `ground at tile ${tx}, ${ty}`).toEqual(left.pixels);
	}
});

test("neighbouring tiles agree on their shared north and south edge, heights and ground", () => {
	for (const [tx, ty] of origins) {
		const south = generateTile(7, tx, ty, SPACING);
		const north = generateTile(7, tx, ty + 1, SPACING);
		const top = edge(south, "north", GRID);
		const bottom = edge(north, "south", GRID);
		expect(bottom.heights, `heights at tile ${tx}, ${ty}`).toEqual(top.heights);
		expect(bottom.pixels, `ground at tile ${tx}, ${ty}`).toEqual(top.pixels);
	}
});

test("the corner sample of four tiles is the same in all of them", () => {
	const last = GRID - 1;
	const corners = [
		generateTile(7, -1, -1, SPACING).heights[last * GRID + last],
		generateTile(7, 0, -1, SPACING).heights[last * GRID],
		generateTile(7, -1, 0, SPACING).heights[last],
		generateTile(7, 0, 0, SPACING).heights[0],
	];
	expect(new Set(corners).size).toBe(1);
});

test("a coarse copy of a tile holds the very same heights as the full tile at the same positions", () => {
	const full = generateTile(7, 14, -9);
	const coarse = generateTile(7, 14, -9, 16);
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
	const tile = generateTile(7, 14, -9);
	expect(tile.heights.length).toBe(tileGrid * tileGrid);
	expect(checksum(tile.heights)).toBe(2173730016);
	expect(checksum(tile.pixels)).toBe(4279987813);
	let low = 65535;
	let high = 0;
	for (const value of tile.heights) {
		low = Math.min(low, value);
		high = Math.max(high, value);
	}
	expect(high).toBeGreaterThan(low);
});
