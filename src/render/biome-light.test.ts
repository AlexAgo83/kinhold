import { expect, test } from "vitest";
import type { BiomeLook } from "../sim/world/biome-look";
import { biomeLight, gradeCurves, sampledTint } from "./biome-light";

test("without a biome look the light is the engine's own and the curves stay off", () => {
	const light = biomeLight(undefined, 0.5);
	expect(light.sun.asArray()).toEqual([1, 1, 1]);
	expect(light.fogShare).toBe(0);
	const settings = { colorCurvesEnabled: true, colorCurves: null };
	gradeCurves(settings, light.grade);
	expect(settings.colorCurvesEnabled).toBe(false);
});

// Lanternfell's own look, as the simulation gives it deep in the biome.
const one = [1, 1, 1] as const;
const lantern: BiomeLook = {
	share: 1,
	ground: one,
	plant: one,
	rock: one,
	fog: { noon: one, dusk: one, add: 0.0016, mul: 3 },
	sun: { noon: one, dusk: one },
	ambient: { noon: one, dusk: one },
	grade: {
		noon: { hue: 215, density: 14, saturation: -15, exposure: 0 },
		dusk: { hue: 255, density: 26, saturation: -10, exposure: 0 },
	},
};

test("deep in Lanternfell the grading turns the short way from noon to dusk and the curves follow", () => {
	const look = lantern;
	const noon = biomeLight(look, 0).grade;
	const dusk = biomeLight(look, 1).grade;
	const half = biomeLight(look, 0.5).grade;
	expect(noon?.hue).toBeCloseTo(look.grade.noon.hue, 5);
	expect(dusk?.hue).toBeCloseTo(look.grade.dusk.hue, 5);
	// Between about 215 and 255 degrees the half-way hue sits between them, not round the far side.
	expect(half?.hue).toBeGreaterThan(Math.min(noon?.hue ?? 0, dusk?.hue ?? 0));
	expect(half?.hue).toBeLessThan(Math.max(noon?.hue ?? 0, dusk?.hue ?? 0));
	const settings = { colorCurvesEnabled: false, colorCurves: null };
	gradeCurves(settings, dusk);
	expect(settings.colorCurvesEnabled).toBe(true);
	expect(settings.colorCurves).not.toBeNull();
});

test("the sampled ground tint matches the look at its grid points and blends in between", () => {
	const read = (x: number, z: number) => [1 + x / 100, 1, 1 - z / 100] as const;
	const tint = sampledTint(read, 0, 0, 64);
	expect(tint(0, 0)).toEqual([1, 1, 1]);
	expect(tint(64, 64)[0]).toBeCloseTo(1.64, 6);
	// A linear look is read back exactly between the grid points.
	expect(tint(17, 41)[0]).toBeCloseTo(1.17, 6);
	expect(tint(17, 41)[2]).toBeCloseTo(0.59, 6);
});
