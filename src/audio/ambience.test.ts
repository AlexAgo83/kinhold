import { expect, test } from "vitest";
import { nightShare, rainGain } from "./ambience";

test("night eases in over dusk and out over dawn", () => {
	expect([12, 19, 20, 21, 2, 5, 6, 7].map(nightShare)).toEqual([
		0, 0, 0.5, 1, 1, 1, 0.5, 0,
	]);
});

test("the rain bed is silent when dry and grows with the rain", () => {
	expect(rainGain(0)).toBe(0);
	expect(rainGain(1)).toBeGreaterThan(rainGain(0.5));
	expect(rainGain(1)).toBeLessThan(0.2);
});
