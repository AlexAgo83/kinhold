import { expect, test } from "vitest";
import { fieldCharacterSession } from "./field-character-session";

/** A character on a clock the test moves; `strip` takes every garment off but the shirt. */
function stage(start: number, strip: boolean, warm = false) {
	let hour = start;
	const session = fieldCharacterSession(
		null,
		start,
		undefined,
		() => hour,
		() => {},
		undefined,
		() => warm,
	);
	if (strip)
		session.pack.items.forEach((item) => {
			if (
				typeof item.at === "string" &&
				item.kind !== "shirt" &&
				item.kind !== "pack"
			)
				item.at = { x: 9, y: 5 };
		});
	session.needs().fatigue = 20;
	return { session, at: (next: number) => (hour = next) };
}

test("a night out in a shirt tires a member and wears the torso; dressed or by the fire it does not", () => {
	// 23 h on the first day, dry: a cold night.
	const bare = stage(23, true);
	const dressed = stage(23, false);
	const fire = stage(23, true, true);
	expect(bare.session.exposure()).toBe("cold");
	expect(dressed.session.exposure()).toBe("covered");
	expect(fire.session.exposure()).toBe("warm");
	for (const { at } of [bare, dressed, fire]) at(25);
	const torso = (s: typeof bare) => s.session.save().profile.health.torso;
	expect(
		bare.session.needs().fatigue - dressed.session.needs().fatigue,
	).toBeGreaterThan(5);
	expect(torso(bare)).toBeLessThan(torso(dressed));
	expect(torso(fire)).toBe(torso(dressed));
});
