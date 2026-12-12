import { expect, test } from "vitest";
import {
	berrySpots,
	berryTriangles,
	bushFerns,
	bushLook,
	flowering,
	fruitOf,
	fullBerries,
	herbLook,
	herbPatchRadius,
	plantTriangles,
} from "./bush-variation";

test("a bush bears while it holds berries, stands bare once picked and shows green berries late in its regrowth", () => {
	expect(fruitOf(2, undefined, 10, 60)).toBe("ripe");
	expect(fruitOf(0, undefined, 10, 60)).toBe("bare");
	expect(fruitOf(0, 70, 10, 60)).toBe("bare");
	expect(fruitOf(0, 70, 39, 60)).toBe("bare");
	expect(fruitOf(0, 70, 40, 60)).toBe("unripe");
	expect(fruitOf(0, 70, 69, 60)).toBe("unripe");
});

test("each bush keeps its own look across loads, and no two of a region look the same", () => {
	expect(bushLook("bush-3")).toEqual(bushLook("bush-3"));
	const looks = Array.from({ length: 12 }, (_, index) =>
		JSON.stringify(bushLook(`bush-${index}`)),
	);
	expect(new Set(looks).size).toBe(12);
	for (const index of [0, 1, 2, 3, 4]) {
		const look = bushLook(`bush-${index}`);
		expect(look.height).toBeGreaterThanOrEqual(0.95);
		expect(look.height).toBeLessThan(1.35);
	}
});

test("berries hang in the upper part of the bush, round its side, and fewer on a lower setting", () => {
	const spots = berrySpots(7, 18);
	expect(spots).toEqual(berrySpots(7, 18));
	expect(berrySpots(7, 8)).toHaveLength(8);
	for (const spot of spots) {
		expect(spot.up).toBeGreaterThanOrEqual(0.3);
		expect(spot.up).toBeLessThan(0.9);
		expect(spot.out).toBeGreaterThanOrEqual(0.7);
		expect(spot.out).toBeLessThan(0.95);
	}
});

test("an herb patch mixes species, always with leaves and a flowering stem", () => {
	expect(herbLook("herbs-1")).toEqual(herbLook("herbs-1"));
	for (let index = 0; index < 20; index++) {
		const { plants } = herbLook(`herbs-${index}`);
		expect(plants.length).toBeGreaterThanOrEqual(3);
		expect(plants.some(({ model }) => flowering(model))).toBe(true);
		expect(plants.some(({ model }) => !flowering(model))).toBe(true);
		// Each plant, squeezed to its width and set off the centre, stays within the patch's reach.
		for (const { x, z, width } of plants)
			expect(Math.hypot(x, z) + width / 2).toBeLessThanOrEqual(herbPatchRadius);
	}
});

test("a bush and an herb patch each stay inside the studio's 5,000 triangle budget for an object", () => {
	expect(
		bushFerns * plantTriangles.fern_02 + fullBerries * berryTriangles,
	).toBeLessThanOrEqual(5000);
	for (let index = 0; index < 40; index++) {
		const triangles = herbLook(`herbs-${index}`).plants.reduce(
			(sum, { model }) => sum + plantTriangles[model],
			0,
		);
		expect(triangles).toBeLessThanOrEqual(5000);
	}
});
