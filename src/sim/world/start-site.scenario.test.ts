import { expect, test } from "vitest";
import { islandLand, seaLevel } from "./island";
import { startSite } from "./start-site";

// The start is searched on the generated world (M-2201): dry, gentle inland ground near the island centre with
// water in reach, the same for a seed and elsewhere for another.
test.each([11, 4101, 7])(
	"seed %i starts on dry, gentle ground near water",
	(seed) => {
		const site = startSite(seed);
		expect(islandLand(seed, site.x, site.y)).toBe(1);
		expect(site.ground).toBeGreaterThan(seaLevel + 20);
		expect(site.slope).toBeLessThanOrEqual(0.05);
		expect(site.water).toBeGreaterThanOrEqual(150);
		expect(site.water).toBeLessThanOrEqual(1000);
		const dx = site.x - 6144;
		expect(Math.sqrt(dx * dx + site.y * site.y)).toBeLessThanOrEqual(5000);
		expect(startSite(seed)).toBe(site);
	},
);

// Two seeds may share a spot (seeds 4101 and 7 do): the search picks among a few hundred candidates.
test("other seeds start elsewhere", () => {
	const spots = new Set(
		[11, 4101, 9277].map((seed) => `${startSite(seed).x},${startSite(seed).y}`),
	);
	expect(spots.size).toBe(3);
});
