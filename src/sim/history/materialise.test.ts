import { beforeAll, describe, expect, it } from "vitest";
import { waterways } from "../world/polylines";
import { resourceFields } from "../world/resource-fields";
import { materialise } from "./materialise";
import { ageOf, alive, runCamp } from "./people";

let camp: ReturnType<typeof runCamp>;
beforeAll(() => {
	waterways(11);
	const area = { column: 100, row: 100, size: 48 };
	camp = runCamp(11, resourceFields(11, area), 100 * 256 + 120, 60);
});

describe("a record becomes a character", () => {
	it("is the same character every time, frozen at the age of the hand-over", () => {
		const person = Array.from({ length: camp.count }, (_, i) => i).find((i) =>
			alive(camp, i),
		);
		if (person === undefined) throw new Error("nobody lives");
		const a = materialise(camp, person, 2);
		const b = materialise(camp, person, 2);
		expect(b).toEqual(a);
		expect(a.profile.age).toBe(ageOf(camp, person));
		expect(a.profile.origin).toBe("gleaner");
		expect(a.gear.some((g) => g.slot === "under")).toBe(true);
	});

	it("draws strength and fighting from the skills of the life", () => {
		const living = Array.from({ length: camp.count }, (_, i) => i).filter((i) =>
			alive(camp, i),
		);
		const fighter = living.reduce(
			(best, i) =>
				(camp.skills[i * 4 + 3] as number) >
				(camp.skills[best * 4 + 3] as number)
					? i
					: best,
			living[0] as number,
		);
		const weakest = living.reduce(
			(worst, i) =>
				(camp.skills[i * 4 + 3] as number) <
				(camp.skills[worst * 4 + 3] as number)
					? i
					: worst,
			living[0] as number,
		);
		expect(
			materialise(camp, fighter, 0).profile.stats.melee.level,
		).toBeGreaterThanOrEqual(
			materialise(camp, weakest, 0).profile.stats.melee.level,
		);
	});
});
