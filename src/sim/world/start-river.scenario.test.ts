import { expect, test } from "vitest";
import { riverDistanceSquared, startCourse, waterways } from "./polylines";
import {
	startFord,
	startRiverDistanceSquared,
	startValley,
} from "./start-river";
import { startSquareMax, startSquareMin } from "./start-square";
import { generateTile } from "./tile-field";

/** The profiled tile at each seed's ford, generated once for both tests (seed 7's is read by each). */
const fordTiles = new Map<number, ReturnType<typeof generateTile>>();
function fordTile(seed: number) {
	const ford = startFord(seed);
	const tile =
		fordTiles.get(seed) ??
		generateTile(
			seed,
			Math.floor(ford.x / 1024),
			Math.floor(ford.y / 1024),
			8,
			{
				startProfile: true,
			},
		);
	fordTiles.set(seed, tile);
	return tile;
}

test("with the start profile a tile at the ford has a river bed", () => {
	const seed = 7;
	const ford = startFord(seed);
	const tx = Math.floor(ford.x / 1024);
	const ty = Math.floor(ford.y / 1024);
	const spacing = 8;
	const grid = 1024 / spacing + 1;
	const plain = generateTile(seed, tx, ty, spacing, { startProfile: false });
	const profiled = fordTile(seed);
	const bed = (pixels: Uint8Array) => {
		let count = 0;
		for (let index = 0; index < grid * grid; index++)
			if ((pixels[index * 4 + 2] as number) > 200) count++;
		return count;
	};
	// The square is baked by default, so the tile has no river of its own without the profile.
	expect(bed(plain.pixels)).toBe(0);
	expect(bed(profiled.pixels)).toBeGreaterThan(20);
});

// One test per seed: each builds its own seed's ravines and tile, so no test carries the three (M-2080).
test.each([7, 11, 1234])(
	"the river across the start square carries water over its bed, shallow at the ford, on world seed %i",
	(seed) => {
		const ford = startFord(seed);
		const tx = Math.floor(ford.x / 1024);
		const ty = Math.floor(ford.y / 1024);
		const { water } = fordTile(seed);
		expect(water).toBeDefined();
		const side = 1024 / 8 + 1;
		let wet = 0;
		for (let at = 0; at < side * side; at++)
			if (!Number.isNaN(water?.[at * 2])) wet++;
		// The ford may lie near the edge of its tile, so the river may cross only part of it.
		expect(wet).toBeGreaterThan(40);
		// At the ford the water stands within a metre of the line's nearest sample: wadeable.
		const column = Math.round((ford.x - tx * 1024) / 8);
		const row = Math.round((ford.y - ty * 1024) / 8);
		let nearest = Number.POSITIVE_INFINITY;
		for (let v = row - 2; v <= row + 2; v++)
			for (let u = column - 2; u <= column + 2; u++) {
				const across = water?.[(v * side + u) * 2 + 1] ?? Number.NaN;
				if (across < nearest) nearest = across;
			}
		expect(nearest).toBeLessThan(12);
	},
);

// One test per seed: each routes its own seed's rivers (M-2191), more than a unit test may take.
test.each([7, 11, 1234])(
	"the river across the square of seed %i runs from border to border through the ford, where the outer river meets it",
	(seed) => {
		const course = startCourse(seed);
		for (const [x, y] of [course[0], course[course.length - 1]] as [
			number,
			number,
		][]) {
			const onBorder =
				x === startSquareMin ||
				x === startSquareMax ||
				y === startSquareMin ||
				y === startSquareMax;
			expect(onBorder).toBe(true);
			expect(startRiverDistanceSquared(seed, x, y)).toBeLessThan(1e-6);
			expect(riverDistanceSquared(waterways(seed), x, y)).toBeLessThan(1e-6);
		}
		const ford = startFord(seed);
		expect(startRiverDistanceSquared(seed, ford.x, ford.y)).toBeLessThan(1e-6);
	},
);

test("the hills open into a valley along the river and stay whole away from it", () => {
	const ford = startFord(7);
	expect(startValley(7, ford.x, ford.y)).toBe(0);
	expect(startValley(7, -1500, 3500)).toBe(1);
});
