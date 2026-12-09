import { expect, test } from "vitest";
import {
	eyePalette,
	hairMultiplier,
	hairPalette,
} from "../render/figure-colours";
import {
	eyeColours,
	hairColours,
	legacyHairColours,
} from "../ui/character-colours";

test("the creator offers the colours the renderer draws", () => {
	expect([...hairColours]).toEqual([...hairPalette]);
	expect([...eyeColours]).toEqual([...eyePalette]);
	for (const colour of legacyHairColours) expect(hairColours).toContain(colour);
});

test("each old hair tone index keeps the multiplier it had", () => {
	const old = [
		[0.35, 0.33, 0.32],
		[0.8, 0.75, 0.72],
		[1, 1, 1],
		[1.5, 0.95, 0.65],
		[2.2, 1.85, 1.25],
		[1.9, 1.85, 1.8],
	];
	for (const [index, colour] of legacyHairColours.entries())
		for (const [c, value] of hairMultiplier(colour).entries())
			expect(value).toBeCloseTo(old[index]?.[c] ?? 0, 1);
});

test("hair multipliers stay within the bounds that keep the strands readable", () => {
	for (const colour of hairPalette)
		for (const value of hairMultiplier(colour)) {
			expect(value).toBeGreaterThanOrEqual(0.04);
			expect(value).toBeLessThanOrEqual(40);
		}
	expect(hairMultiplier("#000000")).toEqual([0.04, 0.04, 0.04]);
	expect(hairMultiplier("not a colour")).toEqual([1, 1, 1]);
	expect(hairMultiplier(undefined)).toEqual([1, 1, 1]);
});
