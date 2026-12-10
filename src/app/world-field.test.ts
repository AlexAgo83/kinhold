import { describe, expect, it } from "vitest";
import { biomeWeightsAt, coarseHeightAt } from "../sim/world/coarse-field";
import { planMinX, planMinY } from "../sim/world/world-plan";
import {
	type Baked,
	biomeColours,
	biomePixels,
	computeField,
	dominantBiome,
	type Field,
	heightPixels,
	pinMargin,
	pinnedHeights,
	pinnedMetres,
	pinnedMetresAt,
	type Slicing,
} from "./world-field";

const instant = (stop = () => false, budget = 1e9): Slicing => {
	let clock = 0;
	return {
		stop,
		progress: () => {},
		now: () => clock++,
		pause: async () => {},
		budget,
	};
};
// 33 x 33 samples, 1,024 m apart: the whole Broad at a test-sized cost.
const stride = 32;

describe("the World tab's generated field", () => {
	it("computes the same values as the simulation functions, whatever the slicing", async () => {
		const whole = await computeField(3, stride, instant());
		const sliced = await computeField(
			3,
			stride,
			instant(() => false, 5),
		);
		expect(whole?.side).toBe(33);
		expect(whole?.cell).toBe(1024);
		expect(sliced?.metres).toEqual(whole?.metres);
		expect(sliced?.weights).toEqual(whole?.weights);
		const x = planMinX + 7 * 1024;
		const y = planMinY + 12 * 1024;
		expect(whole?.metres[12 * 33 + 7]).toBeCloseTo(
			coarseHeightAt(3, x, y, biomeWeightsAt(3, x, y)),
			3,
		);
		const other = await computeField(4, stride, instant());
		expect(other?.metres).not.toEqual(whole?.metres);
	});

	it("yields between slices and stops a stale job", async () => {
		let pauses = 0;
		const slicing: Slicing = {
			...instant(() => pauses >= 3, 1),
			pause: async () => {
				pauses += 1;
			},
		};
		expect(await computeField(1, stride, slicing)).toBeUndefined();
		expect(pauses).toBe(3);
	});

	it("pins the baked height inside its area and fades it out over the margin", () => {
		const baked: Baked = {
			origin: 0,
			extent: 10000,
			heightAt: () => 100,
		};
		expect(pinnedMetres(10, -5, 5000, baked)).toBe(10);
		expect(pinnedMetres(10, 5000, 5000, baked)).toBe(100);
		expect(pinnedMetres(10, pinMargin / 2, 5000, baked)).toBeCloseTo(55);
		expect(pinnedMetres(10, 5000, 5000, undefined)).toBe(10);
	});

	it("reads the pinned height at a point and encodes a whole field", async () => {
		const field = (await computeField(2, stride, instant())) as Field;
		const x = planMinX + 3 * 1024;
		const y = planMinY + 5 * 1024;
		expect(pinnedMetresAt(field, x, y, undefined)).toBe(
			field.metres[5 * 33 + 3],
		);
		expect(
			pinnedMetresAt(field, planMinX - 5000, y, undefined),
		).toBeUndefined();
		expect(pinnedHeights(field, undefined)).toHaveLength(33 * 33);
		const day = heightPixels(field, undefined, false);
		const dusk = heightPixels(field, undefined, true);
		expect(day).toHaveLength(33 * 33 * 4);
		expect(dusk).not.toEqual(day);
	});

	it("paints biome colours north up and names the dominant biome", () => {
		const side = 2;
		const weights = new Uint8Array(side * side * 4);
		// Row 0 (south): saltmeadow then thistlewake; row 1 (north): lanternfell then ochre steps.
		weights.set([0, 255, 0, 0], 0);
		weights.set([0, 0, 0, 255], 4);
		weights.set([255, 0, 0, 0], 8);
		weights.set([0, 0, 255, 0], 12);
		const field: Field = {
			seed: 0,
			stride: 1,
			side,
			cell: 32,
			metres: new Float32Array(4),
			weights,
		};
		const pixels = biomePixels(field, false);
		const red = (line: number, column: number) =>
			pixels[(line * side + column) * 4] ?? 0;
		// Image line 0 is the northern row: lanternfell, then ochre steps.
		expect(red(0, 0)).toBe(biomeColours.lanternfell.day[0]);
		expect(red(0, 1)).toBe(biomeColours["ochre-steps"].day[0]);
		expect(red(1, 0)).toBe(biomeColours.saltmeadow.day[0]);
		expect(dominantBiome(field, planMinX, planMinY)).toBe("saltmeadow");
		expect(dominantBiome(field, planMinX + 32, planMinY + 32)).toBe(
			"ochre-steps",
		);
		expect(dominantBiome(field, planMinX - 500, planMinY)).toBeUndefined();
	});
});
