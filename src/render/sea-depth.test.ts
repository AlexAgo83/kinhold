import { expect, test } from "vitest";
import { deepAlpha, seaAlpha, seaColour } from "./sea-depth";

test("the sea is clear at the waterline and over dry ground, and opaque from 8 m down", () => {
	expect(seaAlpha(0)).toBe(0);
	expect(seaAlpha(-20)).toBe(0);
	expect(seaAlpha(8)).toBeCloseTo(deepAlpha, 9);
	expect(seaAlpha(500)).toBeCloseTo(deepAlpha, 9);
});

test("the opacity only grows with the depth", () => {
	let before = 0;
	for (let depth = 0; depth <= 12; depth += 0.25) {
		expect(seaAlpha(depth)).toBeGreaterThanOrEqual(before);
		before = seaAlpha(depth);
	}
});

test("the colour goes from a lighter turquoise in the shallows to the unchanged deep blue", () => {
	const [shallowRed] = seaColour(0);
	expect(shallowRed).toBeGreaterThan(1);
	expect(seaColour(100)).toEqual([1, 1, 1]);
	for (const depth of [0, 3, 10, 14, 200])
		for (const channel of seaColour(depth)) {
			expect(channel).toBeGreaterThanOrEqual(1);
			expect(channel).toBeLessThanOrEqual(3);
		}
});
