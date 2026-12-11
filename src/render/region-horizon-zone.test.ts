import { expect, test } from "vitest";
import { bakedZone } from "./region-horizon";

test("the baked zone of the horizon is the square of the baked detail tiles, not the old coarse map", () => {
	const inside = bakedZone({ regionMin: -2048, regionMax: 4096 });
	expect(inside(1024, 1024)).toBe(3072);
	expect(inside(-2048, 0)).toBe(0);
	// Thistlewake east and Lanternfell lie inside the old baked coarse map (-15360..17408) but outside the tiles.
	expect(inside(6200, 400)).toBeLessThan(0);
	expect(inside(1000, 8800)).toBeLessThan(0);
});
