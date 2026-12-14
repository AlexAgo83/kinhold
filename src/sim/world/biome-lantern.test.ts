import { beforeAll, expect, test } from "vitest";
import { coldLake, lanternfell } from "./biome-lantern";
import { smoothstep } from "./biome-profile";
import { waterways } from "./polylines";
import { placesOf } from "./seed-places";

// Building the rivers of a seed routes them over the ground, once; the first test to need them would pay for it.
beforeAll(() => {
	waterways(1);
	waterways(7);
	waterways(11);
});

test("the highland mask stays within 0 and 1 and moves with the seed", () => {
	const along = (seed: number) => {
		const values: number[] = [];
		for (let step = 0; step < 40; step++)
			values.push(lanternfell.mask(seed, -9000 + step * 600, 11000));
		return values;
	};
	const one = along(7);
	expect(along(8)).not.toEqual(one);
	for (const value of one) {
		expect(value).toBeGreaterThanOrEqual(0);
		expect(value).toBeLessThanOrEqual(1);
	}
	expect(Math.max(...one)).toBeGreaterThan(0.9);
	expect(Math.min(...one)).toBeLessThan(0.1);
});

test("the cold lake basin pulls the ground onto its flat bed at the centre and not at all far away", () => {
	const lake = coldLake(7);
	// At the lake's centre any coarse height is pulled all the way down to the bed, which lies under the water.
	for (const base of [lake.bed + 30, lake.bed + 120])
		expect(base + lanternfell.offset(7, lake.x, lake.y, base, 0)).toBeCloseTo(
			lake.bed,
			9,
		);
	expect(lake.level).toBeGreaterThan(lake.bed + 15);
	// The anchor moves by at most 300 m, so a point a kilometre and a half away is outside the rim.
	expect(lanternfell.offset(7, 2048, 15800, 60, 0)).toBeCloseTo(0, 12);
});

test("ridges only raise the ground where the highland mask is strong", () => {
	let lifted = 0;
	for (let step = 0; step < 60; step++) {
		const x = -8000 + step * 211;
		const y = 9000 + step * 53;
		const flat = lanternfell.offset(7, x, y, 90, 0);
		const high = lanternfell.offset(7, x, y, 90, 1);
		expect(flat).toBeCloseTo(0, 12);
		expect(high).toBeGreaterThanOrEqual(-8 - 1e-9);
		expect(high).toBeLessThanOrEqual(200 + 1e-9);
		if (high > 10) lifted++;
	}
	expect(lifted).toBeGreaterThan(3);
});

test("the town terraces pull the ground onto 6 m treads", () => {
	// Any seed moves the town by at most 300 m from where its layout puts it, well inside the full radius.
	const town = placesOf(7).find((place) => place.id === "lanternfell");
	if (!town) throw new Error("No Lanternfell town");
	let onTread = 0;
	const total = 50;
	for (let step = 0; step < total; step++) {
		const base = 40 + step * 1.7;
		const height = base + lanternfell.offset(7, town.x, town.y, base, 1);
		const stairs = height / 6;
		if (Math.abs(stairs - Math.round(stairs)) < 1e-9) onTread++;
	}
	expect(onTread / total).toBeGreaterThan(0.6);
});

test("no terrace reaches the massif slopes beyond the town's fade", () => {
	// The anchor moves by at most 300 m: a point 1000 m east of the plan anchor is at least 700 m from the town, where
	// the fade ends. A tread there would be a scarp every few metres on a massif face (the parallel yellow bands).
	for (let step = 0; step < 60; step++) {
		const base = 40 + step * 17.3;
		expect(lanternfell.offset(7, 4062, 12288, base, 0)).toBeCloseTo(0, 9);
		expect(lanternfell.offset(11, 4062, 12288, base, 0)).toBeCloseTo(0, 9);
	}
});

test("the same inputs give the same offset, whatever was asked in between", () => {
	const first = lanternfell.offset(7, 2500, 13000, 70, 0.8);
	lanternfell.offset(11, 100, 100, 30, 0.5);
	expect(lanternfell.offset(7, 2500, 13000, 70, 0.8)).toBe(first);
	expect(smoothstep(0, 1, 0.5)).toBe(0.5);
});
