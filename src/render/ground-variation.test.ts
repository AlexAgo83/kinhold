import { expect, test } from "vitest";
import { groundPatches } from "./ground-variation";

const sample = () =>
	Array.from({ length: 60 * 60 }, (_, index) =>
		groundPatches((index % 60) * 1.7 - 40, Math.floor(index / 60) * 1.7 + 12),
	);

test("ground patches are seeded: the same place gets the same colour every time", () => {
	expect(sample()).toEqual(sample());
});

test("ground patches leave plain meadow and tint some of it, within a gentle range", () => {
	const colours = sample();
	const plain = colours.filter((c) => c.every((value) => value === 1));
	expect(plain.length).toBeGreaterThan(colours.length / 4);
	expect(plain.length).toBeLessThan(colours.length);
	for (const colour of colours)
		for (const value of colour) {
			expect(value).toBeGreaterThan(0.5);
			expect(value).toBeLessThan(1.15);
		}
});
