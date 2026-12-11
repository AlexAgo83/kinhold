import { expect, test } from "vitest";
import { thistlewake } from "./biome-thistlewake";

/** The ford, the centre of the hill country. */
const fordX = 1030;
const fordY = 1030;

test("the hilliness is full around the ford and falls to a gentle prairie far from it", () => {
	expect(thistlewake.mask(7, fordX, fordY)).toBeGreaterThan(0.95);
	expect(thistlewake.mask(7, fordX + 600, fordY - 400)).toBeGreaterThan(0.9);
	const far = thistlewake.mask(7, fordX + 9000, fordY);
	// The prairie keeps 0.22 of the hilliness (M-1999: 0.12 left the calm baked tiles too flat).
	expect(far).toBeGreaterThan(0.2);
	expect(far).toBeLessThan(0.24);
});

test("the mask stays within 0 and 1 and the edge of the hill country moves with the seed", () => {
	const along = (seed: number) => {
		const values: number[] = [];
		for (let step = 0; step < 30; step++)
			values.push(thistlewake.mask(seed, fordX + 1100 + step * 40, fordY));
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

test("the hills are valleys and ridges of a few hundred metres, scaled by the hilliness", () => {
	let low = Number.POSITIVE_INFINITY;
	let high = Number.NEGATIVE_INFINITY;
	for (let step = 0; step < 60; step++) {
		const relief = thistlewake.relief?.(7, fordX + step * 60, fordY, 1) ?? 0;
		low = Math.min(low, relief);
		high = Math.max(high, relief);
	}
	expect(high - low).toBeGreaterThan(40);
	// Half the 330 m swing of the hills either way.
	expect(Math.abs(high)).toBeLessThanOrEqual(165 + 1e-9);
	expect(Math.abs(low)).toBeLessThanOrEqual(165 + 1e-9);
	// The prairie keeps little of them: along the same line its swells and middle relief (M-1999, M-2033)
	// span well under a third of what the hills span.
	let gentleLow = Number.POSITIVE_INFINITY;
	let gentleHigh = Number.NEGATIVE_INFINITY;
	for (let step = 0; step < 60; step++) {
		const relief = thistlewake.relief?.(7, fordX + step * 60, fordY, 0.12) ?? 0;
		gentleLow = Math.min(gentleLow, relief);
		gentleHigh = Math.max(gentleHigh, relief);
	}
	expect(gentleHigh - gentleLow).toBeLessThan((high - low) / 3);
});

test("the eroded grain is small and fades with the hilliness", () => {
	let widest = 0;
	for (let step = 0; step < 80; step++) {
		const hilly = thistlewake.offset(7, fordX + step * 2, fordY, 80, 1, 0);
		const gentle = thistlewake.offset(7, fordX + step * 2, fordY, 80, 0.12, 0);
		widest = Math.max(widest, Math.abs(hilly));
		expect(Math.abs(gentle)).toBeLessThan(Math.abs(hilly) + 6);
	}
	expect(widest).toBeLessThan(8);
	expect(widest).toBeGreaterThan(0.5);
});

test("the same inputs give the same offset, whatever was asked in between", () => {
	const first = thistlewake.offset(7, 1500, 900, 80, 0.8, 12);
	thistlewake.offset(9, -4000, 3000, 20, 0.3, -5);
	expect(thistlewake.offset(7, 1500, 900, 80, 0.8, 12)).toBe(first);
	expect(thistlewake.mask(7, 1500, 900)).toBe(thistlewake.mask(7, 1500, 900));
});
