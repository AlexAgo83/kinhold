import { expect, test } from "vitest";
import { createDressing } from "./dressing";
import {
	riverDistanceSquared,
	roadDistanceSquared,
	startFord,
	waterways,
} from "./polylines";
import { startSite } from "./start-site";

test("no plant grows in a river channel or on a road bed", () => {
	const seed = 7;
	const dressing = createDressing(seed);
	const waters = waterways(seed);
	const cases = [
		{ index: waters.rivers, near: riverDistanceSquared },
		{ index: waters.roads, near: roadDistanceSquared },
	];
	let outside = 0;
	for (const { index, near } of cases) {
		for (let at = 0; at < index.segments.length; at += 4) {
			const x =
				((index.segments[at] as number) + (index.segments[at + 2] as number)) /
				2;
			const y =
				((index.segments[at + 1] as number) +
					(index.segments[at + 3] as number)) /
				2;
			expect(near(waters, x, y)).toBeLessThan(1);
			expect(dressing.blocked(x, y)).toBe(true);
			outside++;
		}
	}
	expect(outside).toBeGreaterThan(20);
});

// A scenario: the start site is searched on the seed (about 0.2 s).
test("the dressing measures the way to the plan's rivers, for the willows", () => {
	// The Great river runs through the ford of the plan; the start site keeps 150 m to 1 km from any water.
	const dressing = createDressing(7);
	const ford = startFord(7);
	const at = dressing.riverDistance(ford.x, ford.y);
	console.log(`CHECK willow river ${at.toFixed(1)} m`);
	expect(at).toBeLessThan(15);
	const site = startSite(7);
	expect(dressing.riverDistance(site.x, site.y)).toBeGreaterThan(140);
});
