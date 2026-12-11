import { expect, test } from "vitest";
import { map, size } from "./skin-paint-fixture";

// The two painting tests are in skin-paint.scenario.test.ts: five paints of a 64 by 64 texture are
// about thirty milliseconds, too much for a unit test on a loaded runner.
test("every texel of the square lands on the chest", () => {
	expect(map.some(Number.isNaN)).toBe(false);
	// The top left texel sits near the top left corner, the bottom right one near the opposite corner.
	expect(map[0]).toBeCloseTo(-0.2, 1);
	expect(map[1]).toBeCloseTo(1.5, 1);
	const last = 3 * (size * size - 1);
	expect(map[last]).toBeCloseTo(0.2, 1);
	expect(map[last + 1]).toBeCloseTo(1.1, 1);
});
