import { describe, expect, it } from "vitest";
import type { PersonRecord } from "./live";
import { materialise } from "./materialise";

const person = (over: Partial<PersonRecord> = {}): PersonRecord => ({
	camp: 3,
	cell: 100 * 256 + 120,
	id: 7,
	role: 1,
	skills: [200, 30, 20, 40],
	age: 33,
	faction: 2,
	...over,
});

describe("a record becomes a character", () => {
	it("is the same character every time, frozen at the age of the hand-over", () => {
		const a = materialise(person(), 11);
		expect(materialise(person(), 11)).toEqual(a);
		expect(a.profile.age).toBe(33);
		expect(a.profile.origin).toBe("gleaner");
		expect(a.profile.trade).toBe("hunter");
		expect(a.gear.some((g) => g.slot === "under")).toBe(true);
		expect(a.gear.some((g) => g.kind === "knife")).toBe(true);
	});

	it("draws strength and fighting from the skills of the life", () => {
		const fighter = materialise(person({ skills: [250, 0, 0, 250] }), 11);
		const weakling = materialise(person({ skills: [0, 0, 0, 0] }), 11);
		expect(fighter.profile.stats.melee.level).toBeGreaterThan(
			weakling.profile.stats.melee.level,
		);
		expect(fighter.profile.stats.strength.level).toBeGreaterThanOrEqual(
			weakling.profile.stats.strength.level,
		);
	});
});
