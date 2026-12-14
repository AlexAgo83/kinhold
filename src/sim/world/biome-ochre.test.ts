import { expect, test } from "vitest";
import { ochreSteps, ravineFieldsOf } from "./biome-ochre";
import { smoothstep } from "./biome-profile";

/** The middle of each ravine field of a seed, where its biome layout puts the Ochre Steps (M-2245). */
const ravineMiddles = (seed: number): [number, number][] =>
	ravineFieldsOf(seed).map((field) => [
		field.reduce((sum, [x]) => sum + x, 0) / field.length,
		field.reduce((sum, [, y]) => sum + y, 0) / field.length,
	]);

test("the mask is zero away from the ravine fields and positive at the heart of one", () => {
	expect(ochreSteps.mask(7, 0, 0)).toBe(0);
	expect(ochreSteps.mask(7, 15000, 12000)).toBe(0);
	// The middle of each ravine field, where seed 7's layout puts it.
	for (const [x, y] of ravineMiddles(7))
		expect(ochreSteps.mask(7, x, y)).toBeGreaterThan(0.9);
});

test("the outline of a ravine field moves with the seed, and the mask stays within 0 and 1", () => {
	const along = (seed: number) => {
		const values: number[] = [];
		for (let step = 0; step < 30; step++)
			values.push(ochreSteps.mask(seed, 5200 + step * 70, -10200));
		return values;
	};
	const one = along(7);
	const other = along(8);
	expect(other).not.toEqual(one);
	for (const value of [...one, ...other]) {
		expect(value).toBeGreaterThanOrEqual(0);
		expect(value).toBeLessThanOrEqual(1);
	}
});

test("the height settles onto flat treads 13 m apart, joined by short cliffs", () => {
	// Away from a ravine, every height lands on a tread of the staircase (20 m plus a whole number
	// of 13 m steps) except on a cliff, which is the smaller part of a step.
	let onTread = 0;
	const total = 400;
	for (let step = 0; step < total; step++) {
		const base = 25 + (step % 20) * 6.3;
		const x = 1000 + step * 137;
		const y = -8000 - step * 59;
		const height = base + ochreSteps.offset(7, x, y, base, 0);
		const stairs = (height - 20) / 13;
		if (Math.abs(stairs - Math.round(stairs)) < 1e-9) onTread++;
	}
	expect(onTread / total).toBeGreaterThan(0.55);
	expect(onTread / total).toBeLessThan(0.95);
});

test("a ravine mask only ever lowers the ground, and by at most the slot depth and the floor sink", () => {
	for (let step = 0; step < 40; step++) {
		const x = 7000 + step * 91;
		const y = -11000 + step * 37;
		const base = 60;
		const flat = ochreSteps.offset(7, x, y, base, 0);
		const carved = ochreSteps.offset(7, x, y, base, 1);
		expect(carved).toBeLessThanOrEqual(flat);
		expect(flat - carved).toBeLessThanOrEqual(138 + 1e-9);
	}
});

test("the same inputs give the same offset, whatever was asked in between", () => {
	const first = ochreSteps.offset(7, 8000, -11000, 80, 1);
	ochreSteps.offset(9, 100, 100, 30, 0.5);
	expect(ochreSteps.offset(7, 8000, -11000, 80, 1)).toBe(first);
});

test("smoothstep is 0 below, 1 above and 0.5 at the middle", () => {
	expect(smoothstep(0.2, 0.8, 0)).toBe(0);
	expect(smoothstep(0.2, 0.8, 1)).toBe(1);
	expect(smoothstep(0.2, 0.8, 0.5)).toBeCloseTo(0.5, 12);
});
