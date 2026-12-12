import { expect, test } from "vitest";
import type { Character } from "./character-creator";
import {
	distinctNames,
	drawName,
	figureStyles,
	generateCompanions,
	seedFrom,
} from "./companions";

test("draws the same two companions for the same seed", () => {
	expect(generateCompanions(7)).toEqual(generateCompanions(7));
	expect(generateCompanions(7)).not.toEqual(generateCompanions(8));
});

test("gives two distinct, valid companions and avoids the taken names", () => {
	for (let seed = 1; seed <= 40; seed++) {
		const [first, second] = generateCompanions(seed, ["Varn", "Isaure"]);
		if (!first || !second) throw new Error("Expected two companions");
		expect(first.name).not.toBe(second.name);
		expect(first.name).not.toBe("Isaure");
		for (const member of [first, second]) {
			expect(figureStyles.heads).toContain(member.head);
			expect(figureStyles.hairs).toContain(member.hair);
			// A new group starts unclothed: the creator offers no outfit.
			expect(member.worn).toEqual([]);
			if (member.body === "woman") expect(member.beard).toBeUndefined();
			expect(member.proportions.build).toBeGreaterThanOrEqual(-1);
			expect(member.proportions.build).toBeLessThanOrEqual(1);
		}
	}
});

test("turns a text into a stable seed", () => {
	expect(seedFrom("Varn")).toBe(seedFrom("Varn"));
	expect(seedFrom("Varn")).not.toBe(seedFrom("Maëlle"));
});

test("renames a companion who shares a name with someone earlier in the group", () => {
	const make = (name: string) =>
		({ name, body: "man", proportions: {}, worn: [] }) as unknown as Character;
	const group = [make("Isaure"), make("isaure"), make("Brann")];
	distinctNames(group);
	expect(new Set(group.map(({ name }) => name.toLowerCase())).size).toBe(3);
	expect(group[0]?.name).toBe("Isaure");
	expect(group[2]?.name).toBe("Brann");
});

test("draws a name from the pool, the same for the same draw, and skips the taken ones", () => {
	const first = drawName([], () => 0);
	expect(drawName([], () => 0)).toBe(first);
	expect(drawName([first], () => 0)).not.toBe(first);
	expect(drawName([first.toUpperCase()], () => 0)).not.toBe(first);
	expect(typeof drawName([], () => 0.999)).toBe("string");
});
