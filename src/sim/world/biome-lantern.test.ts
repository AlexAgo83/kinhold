import { expect, test } from "vitest";
import { lanternfell } from "./biome-lantern";
import { smoothstep } from "./biome-profile";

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

test("the cold lake basin sinks the ground by its depth at the centre and not at all far away", () => {
	// The anchor moves by at most 300 m, so a point a kilometre and a half away is outside the rim.
	let deepest = 0;
	for (let step = 0; step < 21; step++)
		for (let other = 0; other < 21; other++) {
			const offset = lanternfell.offset(
				7,
				1700 + step * 35,
				13500 + other * 35,
				60,
				0,
			);
			if (offset < deepest) deepest = offset;
		}
	expect(deepest).toBeLessThan(-35);
	expect(deepest).toBeGreaterThanOrEqual(-42 - 1e-9);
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
	// Any seed moves the town by at most 300 m, so a point at its plan anchor is well inside the full radius.
	let onTread = 0;
	const total = 50;
	for (let step = 0; step < total; step++) {
		const base = 40 + step * 1.7;
		const height = base + lanternfell.offset(7, 3062, 12288, base, 1);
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
	lanternfell.offset(9, 100, 100, 30, 0.5);
	expect(lanternfell.offset(7, 2500, 13000, 70, 0.8)).toBe(first);
	expect(smoothstep(0, 1, 0.5)).toBe(0.5);
});
