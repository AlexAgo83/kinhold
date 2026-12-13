import { expect, test } from "vitest";
import { riverDistanceSquared, startCourse, waterways } from "./polylines";
import {
	startFord,
	startRiverDistanceSquared,
	startValley,
} from "./start-river";
import { startSquareMax, startSquareMin } from "./start-square";

const seeds = [7, 11, 1234, 99, 2024];

test("the ford lies within 150 m of the centre of the start square for every seed", () => {
	for (const seed of seeds) {
		const ford = startFord(seed);
		expect(Math.hypot(ford.x - 1030, ford.y - 1030)).toBeLessThan(150);
	}
});

test("the river across the square runs from border to border through the ford, where the outer river meets it", () => {
	for (const seed of seeds) {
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
	}
});

test("the hills open into a valley along the river and stay whole away from it", () => {
	const ford = startFord(7);
	expect(startValley(7, ford.x, ford.y)).toBe(0);
	expect(startValley(7, -1500, 3500)).toBe(1);
});
