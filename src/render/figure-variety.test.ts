import { expect, test } from "vitest";
import { figureLook } from "./figure-variety";

const parts = {
	heads: ["face-a", "face-b"],
	hairs: ["crop", "tied"],
	beards: ["full"],
	clips: ["Idle", "Walk", "Chop", "Sit"],
};

test("gives the same person for the same seed and varies across seeds", () => {
	expect(figureLook(7, "villager", parts, true)).toEqual(
		figureLook(7, "villager", parts, true),
	);
	const builds = new Set(
		Array.from({ length: 40 }, (_, seed) =>
			figureLook(seed, "villager", parts, true).proportions.build.toFixed(2),
		),
	);
	expect(builds.size).toBeGreaterThan(20);
});

test("dresses each role and only picks clips the figure has", () => {
	const looks = Array.from({ length: 100 }, (_, seed) => ({
		company: figureLook(seed, "company", parts, false),
		raider: figureLook(seed, "raider", parts, true),
	}));
	for (const { company, raider } of looks) {
		expect([...company.worn].sort()).toEqual(["boots", "trousers", "tunic"]);
		expect(company.beard).toBeUndefined();
		expect(raider.worn.has("trousers")).toBe(true);
		expect(["Chop", "Idle"]).toContain(company.work);
		expect(["Sit", "Idle"]).toContain(company.rest);
		expect(company.proportions.build).toBeGreaterThanOrEqual(-0.9);
		expect(company.proportions.build).toBeLessThanOrEqual(1);
		expect(Math.abs(company.proportions.height - 1)).toBeLessThanOrEqual(0.05);
	}
	// A raider has no garments of its own drawing any more: the scene dresses it in its gear.
	expect(looks.every(({ raider }) => raider.worn.has("tunic"))).toBe(true);
});
