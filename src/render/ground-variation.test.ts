import { expect, test } from "vitest";
import {
	groundNoise,
	groundPatches,
	groundRelief,
	groundSurface,
	placeDetails,
	reliefTint,
	softReliefTint,
	stoneAlbedo,
	stoneFloor,
	stoneLift,
} from "./ground-variation";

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

const flat = () => 0;
const steep = (x: number) => 0.8 * x;
const bowl = (x: number, z: number) => 0.05 * (x * x + z * z);

test("the relief tints steep ground as rock, hollows as moss and flat ground as lush grass", () => {
	const [rockR, rockG] = reliefTint(groundRelief(3, 3, steep));
	expect(rockG).toBeLessThan(0.8);
	expect(Math.abs(rockR - rockG)).toBeLessThan(0.06);
	const [mossR, mossG] = reliefTint(groundRelief(0, 0, bowl));
	expect(mossG - mossR).toBeGreaterThan(0.1);
	const [lushR, lushG] = reliefTint(groundRelief(0, 0, flat));
	expect(lushG).toBeGreaterThan(1);
	expect(lushG).toBeGreaterThan(lushR);
	// Water nearby greens even flat ground.
	const wet = groundRelief(0, 0, flat, () => 2);
	expect(wet.wet).toBe(1);
});

test("surface details are seeded and follow the slope", () => {
	const place = (height: (x: number, z: number) => number) =>
		placeDetails(100, 200, 40, 1, height);
	expect(place(steep)).toEqual(place(steep));
	const onSteep = place(steep);
	const onFlat = place(flat);
	expect(onSteep.pebble.length).toBeGreaterThan(onFlat.pebble.length);
	expect(onFlat.tuft.length).toBeGreaterThan(onSteep.tuft.length);
	expect(onSteep.tuft.length).toBe(0);
	// Nothing lands in the river.
	expect(placeDetails(0, 0, 40, 1, flat, () => 1).tuft).toEqual([]);
	// The full surface colour is the same on every call.
	expect(groundSurface(12.5, -7, bowl, () => 9)).toEqual(
		groundSurface(12.5, -7, bowl, () => 9),
	);
});

test("the relief tint has no hard line: across a sharp change of slope it moves gently", () => {
	// A flat field that turns into a steep bank at x = 0: the tint would jump from lush to rock within a metre.
	const bank = (x: number) => (x < 0 ? 0 : 0.9 * x);
	let hardest = 0;
	let softest = 0;
	for (let x = -12; x < 12; x += 0.5) {
		const at = (px: number) => reliefTint(groundRelief(px, 0, bank));
		const hard = at(x)[1] - at(x + 0.5)[1];
		const soft =
			softReliefTint(x, 0, bank)[1] - softReliefTint(x + 0.5, 0, bank)[1];
		hardest = Math.max(hardest, Math.abs(hard));
		softest = Math.max(softest, Math.abs(soft));
	}
	expect(softest).toBeLessThan(hardest / 2);
});

// Lanternfell's ground multiplier (biome-look.ts) and the macro tint of a ground vertex (ford-ground.ts).
const lanternGround = [0.72, 0.72, 0.86];
const macro = (t: number) => [
	0.76 + (0.886 - 0.76) * t,
	0.82 + (0.91 - 0.82) * t,
	0.65 + (0.8 - 0.65) * t,
];

/** The vertex colour a scree point of Lanternfell gets before the lift, on a face of the given grade. */
const screeColour = (x: number, z: number, grade: number) => {
	const [r, g, b] = groundSurface(x, z, (px) => grade * px);
	const t = groundNoise(x + 17.3, z * 0.93 + 41.1, 61, 11);
	const m = macro(t);
	return [
		(m[0] as number) * r * (lanternGround[0] as number),
		(m[1] as number) * g * (lanternGround[1] as number),
		(m[2] as number) * b * (lanternGround[2] as number),
	] as [number, number, number];
};

test("scree keeps a stone luminance: lit grey-brown, never near black", () => {
	let darkest = 1;
	let before = 1;
	for (let index = 0; index < 400; index++) {
		const x = 37 + index * 13.7;
		const z = 11 + index * 9.1;
		const colour = screeColour(x, z, 0.8);
		before = Math.min(before, stoneAlbedo(colour));
		darkest = Math.min(darkest, stoneAlbedo(stoneLift(colour, 0.95, 0.8)));
	}
	expect(before).toBeLessThan(stoneFloor - 0.05);
	expect(darkest).toBeGreaterThanOrEqual(stoneFloor - 0.04);
});

test("the stone lift leaves flat ground, bare earth and bright stone alone", () => {
	const dark: [number, number, number] = [0.3, 0.3, 0.3];
	expect(stoneLift(dark, 0.95, 0.02)).toEqual(dark);
	expect(stoneLift(dark, 0, 0.8)).toEqual(dark);
	const bright: [number, number, number] = [0.9, 0.9, 0.9];
	expect(stoneLift(bright, 0.95, 0.8)).toEqual(bright);
});
