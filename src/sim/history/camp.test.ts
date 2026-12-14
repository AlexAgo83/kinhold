import { beforeAll, describe, expect, it } from "vitest";
import { waterways } from "../world/polylines";
import { type ResourceFields, resourceFields } from "../world/resource-fields";
import {
	campsAt,
	createRegion,
	regionChecksum,
	ruinsOf,
	runRegion,
	summarise,
	tierOf,
} from "./camp";

const area = { column: 60, row: 108, size: 41 };
let fields: ResourceFields;
const PINNED = -1809892391;
beforeAll(() => {
	waterways(11);
	fields = resourceFields(11, area);
});

describe("camps of a region", () => {
	it("names what stands by its size", () => {
		expect(tierOf(4)).toBe("camp");
		expect(tierOf(12)).toBe("hamlet");
		expect(tierOf(40)).toBe("village");
	});

	it("founds its first camps on sites with food, apart from one another", () => {
		const region = createRegion(11, fields, area, 10);
		expect(region.camps.length).toBeGreaterThan(2);
		for (const camp of region.camps) {
			expect(
				(region.fields.capacity.game[camp.cell] as number) +
					(region.fields.capacity.berries[camp.cell] as number),
			).toBeGreaterThanOrEqual(500);
			expect(camp.people?.living ?? 0).toBe(6);
			expect(camp.parent).toBe(-1);
		}
		const [a, b] = region.camps;
		const dx = Math.abs(((a?.cell ?? 0) % 256) - ((b?.cell ?? 0) % 256));
		const dy = Math.abs(
			Math.floor((a?.cell ?? 0) / 256) - Math.floor((b?.cell ?? 0) / 256),
		);
		expect(Math.max(dx, dy)).toBeGreaterThanOrEqual(4);
	});

	it("is deterministic and keeps its series", () => {
		const a = runRegion(11, fields, area, 8);
		const b = runRegion(11, fields, area, 8);
		expect(Array.from(b.populationSeries)).toEqual(
			Array.from(a.populationSeries),
		);
		expect(a.campSeries[0]).toBe(
			a.camps.filter((c) => c.foundedStep === 0).length,
		);
		expect(campsAt(a, 0).length).toBe(a.campSeries[0]);
	});

	it("reports progress without changing the history, and a summary keeps its checksum", () => {
		const plain = runRegion(11, fields, area, 20);
		const steps: number[] = [];
		const watched = runRegion(11, fields, area, 20, {
			every: 25,
			onProgress: (region) => steps.push(region.step),
		});
		expect(steps).toEqual([25, 50, 75, 80]);
		expect(regionChecksum(watched)).toBe(regionChecksum(plain));
		const summary = summarise(plain);
		expect(regionChecksum(summary)).toBe(regionChecksum(plain));
		expect(campsAt(summary, 60).length).toBe(campsAt(plain, 60).length);
		// The sizes drawn are the people living: the series of camps founded along the way line up with the region.
		const drawn = campsAt(plain, plain.step).reduce(
			(sum, camp) => sum + camp.size,
			0,
		);
		expect(drawn).toBe(plain.populationSeries[plain.step]);
		expect(ruinsOf(summary).length).toBe(ruinsOf(plain).length);
		expect(regionChecksum(plain)).toBe(PINNED);
	});

	it("keeps the live list to the living and lets go of a ruin's people", () => {
		const region = runRegion(11, fields, area, 20);
		for (const camp of region.camps) {
			if (camp.endStep >= 0) expect(camp.people).toBeUndefined();
			else {
				const people = camp.people;
				let living = 0;
				for (let i = 0; i < (people?.count ?? 0); i++)
					if ((people?.death[i] as number) < 0) living++;
				expect(people?.liveN).toBeGreaterThanOrEqual(living);
				expect(people?.living).toBe(living);
			}
		}
	});
});
