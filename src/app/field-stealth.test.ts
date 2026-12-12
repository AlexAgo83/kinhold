import { expect, test } from "vitest";
import { fieldCharacterSession } from "./field-character-session";

/** Stealth experience after a member covers 60 metres at this gait. */
function experienceAfter(gait: "sneak" | "walk") {
	const session = fieldCharacterSession(
		null,
		10,
		undefined,
		() => 10,
		() => {},
	);
	session.complete("travel", 60, { x: 0, y: 0 }, gait);
	return session.save().profile.stats.stealth.experience;
}

test("travelling at the sneak gait trains Stealth and walking does not", () => {
	expect(experienceAfter("sneak")).toBeGreaterThan(experienceAfter("walk"));
	expect(experienceAfter("walk")).toBe(0);
});
