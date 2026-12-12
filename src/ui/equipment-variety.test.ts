import { expect, test } from "vitest";
import { fieldItems } from "../../content/field-inventory";
import { lookAlike, lookOf } from "../../content/item-looks";
import en from "./catalogs/en.json";
import fr from "./catalogs/fr.json";
import { itemLabels } from "./item-labels";

/** The worn categories that have their three kinds (weapons and tools follow: they need combat support). */
const categories = [
	"head",
	"back",
	"under",
	"torso",
	"belt",
	"legs",
	"hands",
	"pack",
	"feet",
] as const;

test("every worn category holds at least three kinds", () => {
	for (const slot of categories) {
		const kinds = Object.entries(fieldItems).filter(([, item]) =>
			item.slots?.includes(slot),
		);
		expect(kinds.length, slot).toBeGreaterThanOrEqual(3);
	}
});

test("every kind has a label, a description and a French and English text", () => {
	const english = en as Record<string, string>;
	const french = fr as Record<string, string>;
	for (const kind of Object.keys(fieldItems)) {
		const labels = itemLabels[kind];
		expect(labels, kind).toBeDefined();
		for (const key of labels?.slice(0, 2) ?? []) {
			expect(english[key as string], `${kind} en`).toBeTruthy();
			expect(french[key as string], `${kind} fr`).toBeTruthy();
		}
	}
});

test("a derived kind is drawn as a kind with its own model, in the same slot", () => {
	for (const [kind, base] of Object.entries(lookAlike)) {
		expect(fieldItems[base], base).toBeDefined();
		expect(lookAlike[base], `${base} is not itself derived`).toBeUndefined();
		const slots = fieldItems[kind]?.slots ?? [];
		expect(slots.some((slot) => fieldItems[base]?.slots?.includes(slot))).toBe(
			true,
		);
		expect(lookOf(kind)).toBe(base);
	}
});
