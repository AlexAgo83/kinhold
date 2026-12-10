import { expect, test } from "vitest";
import {
	eyePalette,
	hairMultiplier,
	hairPalette,
	skinMultiplier,
	skinPalette,
} from "../render/figure-colours";
import {
	eyeColours,
	hairColours,
	layerDensities,
	legacyHairColours,
	legacySkinColours,
	type SkinLayers,
	scarPlaces,
	skinColours,
	skinLayers,
} from "../ui/character-colours";

test("the creator offers the colours the renderer draws", () => {
	expect([...hairColours]).toEqual([...hairPalette]);
	expect([...eyeColours]).toEqual([...eyePalette]);
	for (const colour of legacyHairColours) expect(hairColours).toContain(colour);
	expect([...skinColours]).toEqual([...skinPalette]);
	for (const colour of legacySkinColours) expect(skinColours).toContain(colour);
});

test("skin tones run from very pale to very deep within the multiplier bounds", () => {
	expect(skinPalette).toHaveLength(20);
	const brightness = (hex: string) =>
		[1, 3, 5].reduce(
			(sum, i) => sum + Number.parseInt(hex.slice(i, i + 2), 16),
			0,
		);
	// Each row of three (the last of two) is one depth: every row is darker than the one before.
	const rows = [0, 3, 6, 9, 12, 15, 18].map((start) =>
		Math.max(...skinPalette.slice(start, start + 3).map(brightness)),
	);
	for (const [index, value] of rows.entries())
		if (index) expect(value).toBeLessThan(rows[index - 1] ?? 0);
	for (const colour of skinPalette)
		for (const value of skinMultiplier(colour)) {
			expect(value).toBeGreaterThan(0.025);
			expect(value).toBeLessThan(2.2);
		}
	expect(skinMultiplier(undefined)).toEqual([1, 1, 1]);
	expect(skinMultiplier("#e2b89a").map((value) => value.toFixed(3))).toEqual([
		"1.000",
		"1.000",
		"1.000",
	]);
});

test("every skin layer choice comes back the same from storage, and nothing else does", () => {
	const choices: SkinLayers[] = [];
	for (const freckles of [undefined, ...layerDensities])
		for (const scar of [undefined, ...scarPlaces])
			for (const bodyHair of [undefined, ...layerDensities])
				choices.push(
					Object.fromEntries(
						Object.entries({ freckles, scar, bodyHair }).filter(
							([, value]) => value !== undefined,
						),
					),
				);
	for (const layers of choices) {
		const stored = skinLayers(JSON.parse(JSON.stringify(layers)));
		expect(stored).toEqual(Object.keys(layers).length ? layers : undefined);
	}
	expect(
		skinLayers({ freckles: 4, scar: "leg", bodyHair: "2", tattoo: 1 }),
	).toBeUndefined();
	expect(skinLayers("freckles")).toBeUndefined();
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
