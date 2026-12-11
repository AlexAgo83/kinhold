import { expect, test } from "vitest";
import { extraCandidates, keepChance } from "./dressing-tries";

test("at the meadow weight nothing is added and every usual candidate is kept", () => {
	expect(extraCandidates(100, 1, 1.4, 0)).toBe(0);
	expect(keepChance(0, 10, 1, 1.4)).toBe(1);
	expect(keepChance(9, 10, 1, 1.4)).toBe(1);
});

test("a thinner kind keeps the weight of its usual candidates and draws no extra ones", () => {
	expect(extraCandidates(100, 0.4, 2, 0)).toBe(0);
	expect(keepChance(3, 10, 0.4, 2)).toBeCloseTo(0.4, 10);
});

test("a thicker kind draws extra candidates in proportion to the excess and keeps them by it", () => {
	// A peak of 3 asks for twice the usual count as extra, a weight of 2 keeps half of them.
	expect(extraCandidates(10, 2, 3, 0.99)).toBe(20);
	expect(extraCandidates(10.5, 2, 3, 0.99)).toBe(21);
	expect(keepChance(10, 10, 2, 3)).toBeCloseTo(0.5, 10);
	expect(keepChance(10, 10, 3, 3)).toBe(1);
});
