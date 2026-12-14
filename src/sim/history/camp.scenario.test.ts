import { beforeAll, describe, expect, it } from "vitest";
import { waterways } from "../world/polylines";
import { type ResourceFields, resourceFields } from "../world/resource-fields";
import {
	type Region,
	regionChecksum,
	ruinsOf,
	runRegion,
	wholeMap,
} from "./camp";

const area = { column: 60, row: 108, size: 41 };
let fields: ResourceFields;
let whole: ResourceFields;
beforeAll(() => {
	waterways(11);
	fields = resourceFields(11, area);
	whole = resourceFields(11);
});

describe("a region over a century and a half", () => {
	it("founds, splits and loses camps plausibly, at a measured cost", () => {
		const regions: Region[] = [];
		const t0 = performance.now();
		for (const seed of [11, 12, 13])
			regions.push(runRegion(seed, fields, area, 150));
		const ms = performance.now() - t0;
		let splits = 0;
		let ruins = 0;
		let steps = 0;
		for (const region of regions) {
			steps += region.step;
			for (const camp of region.camps) {
				expect(
					(region.fields.capacity.game[camp.cell] as number) +
						(region.fields.capacity.berries[camp.cell] as number),
				).toBeGreaterThanOrEqual(500);
				if (camp.parent >= 0) {
					splits++;
					expect(camp.parent).toBeLessThan(region.camps.indexOf(camp));
				}
			}
			for (const ruin of ruinsOf(region)) {
				ruins++;
				expect(ruin.endStep).toBeGreaterThan(ruin.foundedStep - 1);
				expect(ruin.cause).toBeGreaterThanOrEqual(0);
			}
		}
		const last = regions.map(
			(r) =>
				`${r.campSeries[r.step]} camps ${r.populationSeries[r.step]} people (${r.camps.length} founded)`,
		);
		console.log(
			`CHECK camps seeds 11-13 over 150 years: ${last.join(" | ")}; ${splits} splits, ${ruins} ruins`,
		);
		console.log(
			`CHECK camps ${steps} region-steps in ${ms.toFixed(0)} ms: ${((ms * 1000) / steps).toFixed(0)} us per region-step`,
		);
		expect(splits).toBeGreaterThan(0);
		expect(ruins).toBeGreaterThan(0);
		expect(ms).toBeLessThan(1800);
	});

	it("lives the whole map for a century within the budget", () => {
		const t0 = performance.now();
		const region = runRegion(11, whole, wholeMap, 100, {
			first: 20,
			limit: 60,
		});
		const ms = performance.now() - t0;
		let steps = 0;
		for (let i = 0; i <= region.step; i++)
			steps += region.populationSeries[i] as number;
		console.log(
			`CHECK world 100 years: ${region.standing} camps standing, ${region.populationSeries[region.step]} people, ${region.camps.length} founded, ${ms.toFixed(0)} ms, ${((ms * 1000) / steps).toFixed(2)} us per person-step`,
		);
		expect(region.standing).toBeGreaterThan(10);
		// The summary of the run, pinned: any change to the rules moves it on purpose.
		expect(regionChecksum(region)).toBe(2087222667);
		expect(ms).toBeLessThan(1500);
	});
});
