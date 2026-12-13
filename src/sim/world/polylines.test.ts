import { expect, test } from "vitest";
import {
	falloff,
	riverDistanceSquared,
	roadBed,
	roadDistanceSquared,
	waterways,
	waterwaysTouch,
} from "./polylines";

test("the waterways of a seed are built once and are the same object afterwards", () => {
	expect(waterways(7)).toBe(waterways(7));
	expect(waterways(7)).not.toBe(waterways(8));
});

test("the same seed gives the same lines and another seed moves them", () => {
	const a = waterways(7).rivers.segments;
	const b = waterways(8).rivers.segments;
	expect(a.length).toBe(waterways(7).rivers.segments.length);
	expect(Array.from(b)).not.toEqual(Array.from(a));
});

test("the Great river outside the start square meets its start course on the square's border, whatever the seed", () => {
	// Since M-2191 the river is routed across the square; its course there is kept apart for the start river.
	for (const seed of [1, 7, 99]) {
		const waters = waterways(seed);
		const course = waters.start;
		expect(course.length).toBeGreaterThan(2);
		for (const [x, y] of [course[0], course[course.length - 1]] as [
			number,
			number,
		][]) {
			expect(y === -2048 || y === 4096 || x === -2048 || x === 4096).toBe(true);
			expect(riverDistanceSquared(waters, x, y)).toBeLessThan(1e-6);
		}
	}
});

test("nothing is near a river or a road in the middle of the baked square's far corner", () => {
	const waters = waterways(7);
	expect(riverDistanceSquared(waters, 20000, -14000)).toBe(
		Number.POSITIVE_INFINITY,
	);
	expect(roadDistanceSquared(waters, 20000, -14000)).toBe(
		Number.POSITIVE_INFINITY,
	);
	expect(waterwaysTouch(waters, 20000, -15000, 21000, -14000)).toBe(false);
});

test("a tile on the baked river touches the waterways", () => {
	expect(waterwaysTouch(waterways(7), 0, -2048, 1024, -1024)).toBe(true);
});

test("the carving profiles fall from 1 at the line to 0 at their reach", () => {
	expect(falloff(0, 24)).toBe(1);
	expect(falloff(24 * 24, 24)).toBe(0);
	expect(falloff(300, 24)).toBeGreaterThan(0);
	expect(falloff(300, 24)).toBeLessThan(1);
	expect(roadBed(0)).toBe(1);
	expect(roadBed(36 * 36)).toBe(0);
});
