import { expect, test } from "vitest";
import { startFord } from "./start-river";

// The ford is a hash of the seed: cheap. What needs the routed rivers is in start-river.scenario.test.ts.
const seeds = [7, 11, 1234, 99, 2024];

test("the ford lies within 150 m of the centre of the start square for every seed", () => {
	for (const seed of seeds) {
		const ford = startFord(seed);
		expect(Math.hypot(ford.x - 1030, ford.y - 1030)).toBeLessThan(150);
	}
});
