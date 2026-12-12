import { beforeAll, describe, expect, it } from "vitest";
import { waterways } from "../sim/world/polylines";
import { planMinX, planMinY } from "../sim/world/world-plan";
import {
	biomeColours,
	biomePixels,
	computeField,
	dominantBiome,
	type Field,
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

// Building the rivers of a seed routes them over the ground, once; the first test to need them would pay for it.
beforeAll(() => {
	for (const seed of [1, 7, 12345]) waterways(seed);
});

describe("the World tab's generated field", () => {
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
