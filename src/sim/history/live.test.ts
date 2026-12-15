import { beforeAll, describe, expect, it } from "vitest";
import { waterways } from "../world/polylines";
import { resourceFields } from "../world/resource-fields";
import { runRegion } from "./camp";
import { politicsOf } from "./faction";
import {
	handOver,
	materialisedMost,
	materialising,
	perSettlement,
	personKey,
	pointOf,
	type Settlement,
} from "./live";

const settlement = (camp: number, cell: number, people = 8): Settlement => ({
	camp,
	cell,
	tier: "hamlet",
	faction: 0,
	people: Array.from({ length: people }, (_, id) => ({
		camp,
		cell,
		id,
		role: 2,
		skills: [10, 10, 10, 10],
		age: 30,
		faction: 0,
	})),
});

describe("who becomes a character near the player", () => {
	it("takes the nearest settlements first, a few people each, and never past the cap", () => {
		const here = pointOf(128 * 256 + 100);
		const settlements = [
			settlement(0, 128 * 256 + 100),
			settlement(1, 128 * 256 + 102),
			settlement(2, 128 * 256 + 103),
			settlement(3, 128 * 256 + 104),
			settlement(4, 128 * 256 + 105),
			settlement(5, 128 * 256 + 106),
			settlement(6, 128 * 256 + 150),
		];
		const chosen = materialising(settlements, here);
		expect(chosen.length).toBeLessThanOrEqual(materialisedMost);
		expect(chosen.slice(0, perSettlement).every((p) => p.camp === 0)).toBe(
			true,
		);
		expect(chosen.some((p) => p.camp === 6)).toBe(false);
		// The same place always gives the same people, in the same order.
		expect(materialising(settlements, here).map(personKey)).toEqual(
			chosen.map(personKey),
		);
	});

	it("falls back to records when the player leaves, and never brings back the killed", () => {
		const settlements = [settlement(0, 128 * 256 + 100)];
		const near = pointOf(128 * 256 + 100);
		const far = pointOf(128 * 256 + 140);
		expect(materialising(settlements, near).length).toBe(perSettlement);
		expect(materialising(settlements, far)).toEqual([]);
		const killed = (camp: number, id: number) => camp === 0 && id < 3;
		const after = materialising(settlements, near, killed);
		expect(after.every((p) => p.id >= 3)).toBe(true);
		expect(after.length).toBe(perSettlement);
	});
});

describe("the hand-over of a history", () => {
	let region: ReturnType<typeof runRegion>;
	beforeAll(() => {
		waterways(11);
		const area = { column: 60, row: 108, size: 41 };
		region = runRegion(11, resourceFields(11, area), area, 20);
	});

	it("hands over the living of each standing camp, with the age they have", () => {
		const politics = politicsOf(11, region.camps, 20);
		const settlements = handOver(region, politics);
		expect(settlements.length).toBe(region.standing);
		let people = 0;
		for (const s of settlements) {
			people += s.people.length;
			for (const p of s.people) expect(p.age).toBeGreaterThanOrEqual(0);
		}
		expect(people).toBe(region.populationSeries[region.step]);
	});
});
