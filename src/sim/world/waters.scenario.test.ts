import { expect, test } from "vitest";
import { basinLakes } from "./basin-lakes";
import { coarseHeightAt } from "./coarse-field";
import { createDressing } from "./dressing";
import { standingWater } from "./waters";

test("the open sea and a basin lake are water, inland ground and the start square are not", () => {
	const seed = 4101;
	expect(standingWater(seed, -10000, -16000)).toBe(true);
	const lake = basinLakes(seed)[0];
	expect(lake).toBeDefined();
	if (!lake) return;
	// The middle of a lake lies under its level.
	expect(coarseHeightAt(seed, lake.x, lake.y)).toBeLessThan(lake.level);
	expect(standingWater(seed, lake.x, lake.y)).toBe(true);
	expect(standingWater(seed, lake.x + lake.radius * 3, lake.y)).toBe(false);
	expect(standingWater(seed, 1030, 1030)).toBe(false);
});

test("the flora keeps out of the sea and of a lake", () => {
	const seed = 4101;
	const dressing = createDressing(seed);
	expect(dressing.blocked(-10000, -16000)).toBe(true);
	const lake = basinLakes(seed)[0];
	if (lake) expect(dressing.blocked(lake.x, lake.y)).toBe(true);
});
