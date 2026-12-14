import { beforeAll, describe, expect, it } from "vitest";
import { waterways } from "../world/polylines";
import { type ResourceFields, resourceFields } from "../world/resource-fields";
import { chooseSite, runCamp } from "./people";

const near = 128 * 256 + 80;
const area = { column: 70, row: 118, size: 21 };
let fields: ResourceFields;
let cell = 0;
beforeAll(() => {
	waterways(11);
	fields = resourceFields(11, area);
	cell = chooseSite(fields, near, 8);
});

describe("a camp over a hundred years", () => {
	it("lives or dies plausibly over several seeds, at a measured cost", () => {
		const seeds = Array.from({ length: 16 }, (_, i) => 11 + i);
		const t0 = performance.now();
		let personSteps = 0;
		let campSteps = 0;
		let extinct = 0;
		const ends: number[] = [];
		for (const seed of seeds) {
			const h = runCamp(seed, fields, cell, 100);
			campSteps += h.series.length - 1;
			for (const count of h.series) personSteps += count;
			if (h.extinctStep >= 0) extinct++;
			ends.push(h.series[h.series.length - 1] as number);
			expect(Math.max(...h.series)).toBeLessThan(1000);
		}
		const ms = performance.now() - t0;
		ends.sort((a, b) => a - b);
		console.log(
			`CHECK people ${seeds.length} camps of 100 years: ${extinct} extinct, end population min ${ends[0]} median ${ends[ends.length >> 1]} max ${ends[ends.length - 1]}`,
		);
		console.log(
			`CHECK people ${campSteps} camp-steps, ${personSteps} person-steps in ${ms.toFixed(1)} ms: ${((ms * 1000) / campSteps).toFixed(1)} us per camp-step, ${((ms * 1e6) / personSteps).toFixed(0)} ns per person-step`,
		);
		expect(extinct).toBeLessThan(seeds.length);
		expect(ms).toBeLessThan(1500);
	});
});
