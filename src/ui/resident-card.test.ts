import { expect, test } from "vitest";
import en from "./catalogs/en.json";
import { createTranslator } from "./catalogs/format-message";
import fr from "./catalogs/fr.json";
import {
	type InspectedResident,
	residentNameKeys,
	shownResident,
} from "./resident-card";

const resident: InspectedResident = {
	index: 2,
	name: 5,
	doing: "idle",
	cold: false,
	hunger: 61.4,
	fatigue: 20.2,
	morale: 55.5,
};

test("the card shows the name, what it does, warmth and the three needs", () => {
	const shown = shownResident(resident, createTranslator(["en"]));
	expect(shown.id).toBe("resident:2");
	expect(shown.name).toBe(en.residentName5);
	expect(shown.summary).toBe(
		"Resting by its fire. Warm. Hunger 61, fatigue 20, morale 56.",
	);
	expect(shown.actions).toEqual([]);
});

test("a cold resident says so, and a dead one only says where it lies", () => {
	const t = createTranslator(["fr"]);
	expect(shownResident({ ...resident, cold: true }, t).summary).toContain(
		fr.residentCold,
	);
	const dead = shownResident({ ...resident, doing: "dead" }, t);
	expect(dead.summary).toBe(fr.residentDoingDead);
});

test("every name and every doing has a text in both languages", () => {
	for (const key of residentNameKeys) {
		expect(en[key].length).toBeGreaterThan(0);
		expect(fr[key].length).toBeGreaterThan(0);
	}
	for (const doing of [
		"idle",
		"toFire",
		"lighting",
		"toBed",
		"sleeping",
		"eating",
		"cooking",
		"foraging",
		"gathering",
		"treating",
		"fleeing",
		"dead",
	] as const)
		for (const locale of ["en", "fr"] as const)
			expect(
				shownResident({ ...resident, doing }, createTranslator([locale]))
					.summary.length,
			).toBeGreaterThan(0);
});
