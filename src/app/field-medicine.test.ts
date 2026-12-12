import { expect, test } from "vitest";
import { fieldCharacterSession } from "./field-character-session";

/** Hours a herb takes off a patient's wound when the healer has this Medicine level. */
function hoursTaken(level: number) {
	const patient = fieldCharacterSession(
		null,
		10,
		undefined,
		() => 10,
		() => {},
	).save().profile;
	// A new character may already carry a wound: keep only a fresh, slower one.
	patient.wounds.splice(0, patient.wounds.length, {
		part: "leftArm",
		healsAt: 100,
		strengthFactor: 0.5,
		bleeding: false,
	});
	const healer = fieldCharacterSession(
		null,
		10,
		undefined,
		() => 10,
		() => {},
	);
	healer.save().profile.stats.medicine.level = level;
	healer.pack.items.push({ id: "herb", kind: "herbs", at: { x: 9, y: 5 } });
	expect(healer.treat("herb", { x: 0, y: 0 }, patient)).toBe(true);
	return 100 - (patient.wounds[0]?.healsAt ?? 100);
}

test("a healer's Medicine level scales the healing, the patient's does not matter", () => {
	// A herb heals 8 hours, times 1 + level / 100.
	expect(hoursTaken(1)).toBeCloseTo(8.08);
	expect(hoursTaken(51)).toBeCloseTo(12.08);
	expect(hoursTaken(101)).toBeCloseTo(16.08);
});
