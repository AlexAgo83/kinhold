import { expect, test } from "vitest";
import { figureStyles, generateCompanions, seedFrom } from "./companions";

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
			expect(member.worn).toEqual(["tunic", "trousers", "boots"]);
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
