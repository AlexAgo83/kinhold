import { beforeAll, expect, test } from "vitest";
import { waterways } from "./polylines";
import { generateTile } from "./tile-field";

// Seed 7's waterways and layout are built here, outside the test's budget.
beforeAll(() => {
	waterways(7);
	generateTile(7, 8, 0, 16);
});

test("a high Lanternfell tile carries snow apart from its blend, a Thistlewake tile none", () => {
	// Seed 7's tile -8, -4 is Lanternfell at about 700 m.
	const high = generateTile(7, -8, -4, 16);
	expect(high.snow?.length).toBe(65 * 65);
	expect(high.snow?.every((byte) => byte === 255)).toBe(true);
	expect(generateTile(7, 8, 0, 16).snow).toBeUndefined();
});
