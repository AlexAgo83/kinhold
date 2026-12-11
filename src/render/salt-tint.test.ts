import { expect, test } from "vitest";
import { saltScale, saltTint, saltWeights } from "./salt-tint";

test("alpha 255 is no salt and leaves the ground colour alone", () => {
	expect(saltTint(255)).toEqual([1, 1, 1]);
});

test("a full crust brightens the ground and a full pool edge darkens it", () => {
	const crust = saltTint(255 - 15 * 16);
	const pool = saltTint(255 - 15);
	for (const channel of crust) expect(channel).toBeGreaterThan(1.2);
	for (const channel of pool) expect(channel).toBeLessThan(0.8);
});

test("the crust and the pool read from the byte as the generator packs it", () => {
	// The generator packs 255 minus (crust * 16 + pool): half a crust sits between none and full.
	const half = saltTint(255 - 8 * 16);
	const full = saltTint(255 - 15 * 16);
	expect(half[0]).toBeGreaterThan(1);
	expect(half[0]).toBeLessThan(full[0]);
});

test("at the noon scale the tint is what it was, and a smaller scale only lowers the blue", () => {
	const full = 255 - 15 * 16;
	expect(saltTint(full, 1)).toEqual(saltTint(full));
	const night = saltTint(full, 0.7);
	const noon = saltTint(full, 1);
	expect(night[0]).toBe(noon[0]);
	expect(night[1]).toBe(noon[1]);
	expect(night[2]).toBeLessThan(noon[2]);
});

test("the blue lift follows the light down by a share of the way to white, and stops at the red and green lift", () => {
	expect(saltScale(1)).toBe(1);
	// Light a lot cooler than noon: the lift is cut, never below the red and green lift (1.3 of 2.5).
	expect(saltScale(1.7)).toBeLessThan(0.9);
	expect(saltScale(1.7)).toBeGreaterThan(0.52);
	expect(saltScale(50)).toBeCloseTo(0.52, 5);
	// Warmer than noon (dawn, dusk): the day look stays as it is.
	expect(saltScale(0.8)).toBe(1);
});

test("a salt weight reads back from the byte as the generator packs it", () => {
	expect(saltWeights(255)).toBeUndefined();
	expect(saltWeights(255 - 15 * 16 - 15)).toEqual({ salt: 1, pool: 1 });
	expect(saltWeights(255 - 8 * 16)?.salt).toBeCloseTo(8 / 15, 9);
});
