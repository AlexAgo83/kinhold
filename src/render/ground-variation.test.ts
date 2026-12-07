import { expect, test } from "vitest";
import { groundPatches } from "./ground-variation";

const sample = () =>
	Array.from({ length: 30 * 30 }, (_, index) =>
		groundPatches((index % 30) * 3.4 - 40, Math.floor(index / 30) * 3.4 + 12),
	);

test("ground patches are seeded: the same place gets the same colour every time", () => {
	expect(sample()).toEqual(sample());
});

test("ground patches leave plain meadow and tint some of it, within a gentle range", () => {
	const colours = sample();
	const plain = colours.filter((c) => c.every((value) => value === 1));
	expect(plain.length).toBeGreaterThan(colours.length / 4);
	expect(plain.length).toBeLessThan(colours.length);
	const values = colours.flat();
	expect(Math.min(...values)).toBeGreaterThan(0.5);
	expect(Math.max(...values)).toBeLessThan(1.15);
});
