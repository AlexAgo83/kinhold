import { expect, test } from "vitest";
import { basinLakes } from "./basin-lakes";
import { coarseHeightAt } from "./coarse-field";
import { islandLand } from "./island";

// Seed 9277 has no lake since a road may no longer cross one (M-2188): its only hollow lay under a road.
const seeds = [4101, 11];

test("a seed has a few lakes, each wholly on land and away from the start square", () => {
	for (const seed of seeds) {
		const lakes = basinLakes(seed);
		expect(lakes.length).toBeGreaterThan(0);
		expect(lakes.length).toBeLessThanOrEqual(6);
		for (const lake of lakes) {
			expect(islandLand(seed, lake.x, lake.y)).toBe(1);
			const inStart =
				lake.x + lake.radius > -3072 &&
				lake.x - lake.radius < 5120 &&
				lake.y + lake.radius > -3072 &&
				lake.y - lake.radius < 5120;
			expect(inStart).toBe(false);
		}
	}
});

test("the water of a lake never stands above its shore and lies over its middle", () => {
	for (const seed of seeds)
		for (const lake of basinLakes(seed)) {
			expect(lake.level).toBeGreaterThan(coarseHeightAt(seed, lake.x, lake.y));
			for (const [dx, dy] of [
				[1, 0],
				[0, 1],
				[-1, 0],
				[0, -1],
			] as const) {
				const shore = coarseHeightAt(
					seed,
					lake.x + dx * lake.radius,
					lake.y + dy * lake.radius,
				);
				expect(lake.level).toBeLessThan(shore + 6);
			}
		}
});

test("the lakes of a seed are the same each time and keep apart", () => {
	const first = basinLakes(4101);
	expect(basinLakes(4101)).toBe(first);
	for (const a of first)
		for (const b of first)
			if (a !== b)
				expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(4000);
});
