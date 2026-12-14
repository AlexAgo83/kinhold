import { expect, test } from "vitest";
import { saltmeadow } from "./biome-saltmeadow";
import { placesOf } from "./seed-places";

/** The salt post where seed 7's biome layout puts it (M-2245), and a point of the plan moved with it. */
const post = placesOf(7).find((place) => place.id === "salt-post") ?? {
	x: 14336,
	y: -2575,
};
const nearPost = (x: number, y: number): [number, number] => [
	post.x + x - 14336,
	post.y + y + 2575,
];

/** The offset at a point with the slow relief read at that same point instead of on the lattice. */
const at = (seed: number, x: number, y: number, base: number, mask: number) =>
	saltmeadow.offset(
		seed,
		x,
		y,
		base,
		mask,
		saltmeadow.relief?.(seed, x, y, mask) ?? 0,
	);

test("the pan mask stays within 0 and 1 and moves with the seed", () => {
	const along = (seed: number) => {
		const values: number[] = [];
		for (let step = 0; step < 40; step++)
			values.push(saltmeadow.mask(seed, 12500 + step * 240, -4000));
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

test("a pan is level to within its cracks and pools, and never rises", () => {
	let lowest = 0;
	let highest = -1;
	let hollowed = 0;
	for (let step = 0; step < 400; step++) {
		// Far from the lagoon, so only the crust and the pools act.
		const offset = at(7, 18000 + step * 37, -9000 + step * 11, 50, 1);
		lowest = Math.min(lowest, offset);
		highest = Math.max(highest, offset);
		if (offset < -0.3) hollowed++;
	}
	expect(highest).toBeLessThanOrEqual(0);
	// Cracks 0.04 m and pools 0.45 m at most.
	expect(lowest).toBeGreaterThanOrEqual(-0.49 - 1e-9);
	expect(hollowed).toBeGreaterThan(0);
});

test("cracks cut the crust a few centimetres, and only in a pan", () => {
	let cracked = 0;
	let deepest = 0;
	for (let step = 0; step < 600; step++) {
		const x = 19000 + step * 1.9;
		const y = -12000 + step * 0.7;
		const pan = at(7, x, y, 50, 1);
		expect(at(7, x, y, 50, 0)).toBeGreaterThanOrEqual(0);
		if (pan < 0 && pan > -0.3) cracked++;
		deepest = Math.min(deepest, pan);
	}
	expect(cracked).toBeGreaterThan(5);
	expect(deepest).toBeGreaterThanOrEqual(-0.49 - 1e-9);
});

test("dunes rise only where the pans give way, to a few metres", () => {
	let highest = 0;
	for (let step = 0; step < 400; step++) {
		const x = 19000 + step * 53;
		const y = -9000 + step * 29;
		expect(at(7, x, y, 50, 1)).toBeLessThanOrEqual(0);
		const dune = at(7, x, y, 50, 0);
		expect(dune).toBeLessThanOrEqual(3.2 + 1e-9);
		highest = Math.max(highest, dune);
	}
	expect(highest).toBeGreaterThan(2);
});

test("the lagoon hollows the ground by its depth at the centre and not at all far away", () => {
	// The anchor moves by at most 300 m, so a point 1.2 km away is outside the rim.
	let deepest = 0;
	for (let step = 0; step < 21; step++)
		for (let other = 0; other < 21; other++) {
			const offset = at(
				7,
				...nearPost(14000 + step * 35, -2900 + other * 35),
				50,
				0.5,
			);
			if (offset < deepest) deepest = offset;
		}
	expect(deepest).toBeLessThan(-1.2);
	expect(deepest).toBeGreaterThanOrEqual(-1.4 - 0.5 - 1e-9);
	expect(at(7, ...nearPost(14336, -1300), 50, 0)).toBeGreaterThanOrEqual(0);
});

test("the same inputs give the same offset, whatever was asked in between", () => {
	const first = at(7, 15500, -3000, 40, 0.7);
	at(9, 100, 100, 30, 0.5);
	expect(at(7, 15500, -3000, 40, 0.7)).toBe(first);
});
