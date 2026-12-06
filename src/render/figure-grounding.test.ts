import { expect, test } from "vitest";
import { easeHipDrop, within } from "./figure-grounding";

test("hips drop at once to plant a foot and rise back gradually", () => {
	expect(easeHipDrop(0, -0.1, 16)).toBe(-0.1);
	const rising = easeHipDrop(-0.1, 0, 16);
	expect(rising).toBeLessThan(-0.08);
	expect(rising).toBeGreaterThan(-0.1);
	let hips = -0.1;
	for (let frame = 0; frame < 30; frame++) hips = easeHipDrop(hips, 0, 16);
	expect(hips).toBeGreaterThan(-0.003);
	expect(easeHipDrop(-0.1, 0, 0)).toBe(0);
});

test("a stance window may wrap past the end of the cycle", () => {
	expect(within(0.98, [0.965, 0.3])).toBe(true);
	expect(within(0.1, [0.965, 0.3])).toBe(true);
	expect(within(0.5, [0.965, 0.3])).toBe(false);
	expect(within(0.55, [0.465, 0.695])).toBe(true);
	expect(within(0.8, [0.465, 0.695])).toBe(false);
});
