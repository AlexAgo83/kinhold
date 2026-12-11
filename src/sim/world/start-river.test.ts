import { expect, test } from "vitest";
import { riverExits } from "./polylines";
import {
	startFord,
	startRiverDistanceSquared,
	startValley,
} from "./start-river";

const seeds = [7, 11, 1234, 99, 2024];

test("the ford lies within 150 m of the centre of the start square for every seed", () => {
	for (const seed of seeds) {
		const ford = startFord(seed);
		expect(Math.hypot(ford.x - 1030, ford.y - 1030)).toBeLessThan(150);
	}
});

test("the river across the square starts and ends on the fixed exits and crosses the ford", () => {
	for (const seed of seeds) {
		for (const exit of riverExits)
			expect(startRiverDistanceSquared(seed, exit.x, exit.y)).toBeLessThan(
				1e-6,
			);
		const ford = startFord(seed);
		expect(startRiverDistanceSquared(seed, ford.x, ford.y)).toBeLessThan(1e-6);
	}
});

test("the river leaves each exit along the exit's own direction", () => {
	// 30 m inside the square along the exit direction, the river is still within a few metres.
	for (const seed of seeds)
		for (const exit of riverExits) {
			const x = exit.x - exit.dx * 30;
			const y = exit.y - exit.dy * 30;
			expect(startRiverDistanceSquared(seed, x, y)).toBeLessThan(4 * 4);
		}
});

test("the hills open into a valley along the river and stay whole away from it", () => {
	const ford = startFord(7);
	expect(startValley(7, ford.x, ford.y)).toBe(0);
	expect(startValley(7, -1500, 3500)).toBe(1);
});
