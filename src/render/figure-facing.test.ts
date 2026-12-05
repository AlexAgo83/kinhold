import { expect, test } from "vitest";
import { turnToward } from "./figure-facing";

test("eases the facing toward the heading the short way round", () => {
	const half = turnToward(0, 1, 120 * Math.LN2, false);
	expect(half).toBeCloseTo(0.5, 5);
	// From just below +pi to just above -pi is a small turn, not a full spin.
	const across = turnToward(3, -3, 120 * Math.LN2, false);
	expect(across).toBeGreaterThan(3);
	expect(across - 3).toBeCloseTo((2 * Math.PI - 6) / 2, 5);
	expect(turnToward(0, 2, 16, true)).toBe(2);
	expect(turnToward(0.0005, 0, 16, false)).toBe(0);
});
