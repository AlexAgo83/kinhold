import { beforeAll, describe, expect, it, test } from "vitest";
import {
	biomeWeightsAt,
	coarseCell,
	coarseHeightAt,
	coarseSide,
	encodeHeight,
	gorgeShare,
	outlineShift,
} from "./coarse-field";
import { waterways } from "./polylines";
import { placesOf } from "./seed-places";
import { biomeAt, biomeIds, places } from "./world-plan";

const range = { min: -151.488, max: 388.142 };

// Building the rivers of a seed routes them over the ground, once; the first test to need them would pay for it.
beforeAll(() => {
	waterways(7);
});

describe("the coarse field", () => {
	it("covers the plan frame at 32 m", () => {
		expect(coarseCell).toBe(32);
		expect(coarseSide).toBe(1025);
	});

	it("does not depend on the order the samples are asked in", () => {
		const forward = [0, 1, 2].map((i) => coarseHeightAt(7, i * 900, 500));
		const backward = [2, 1, 0].map((i) => coarseHeightAt(7, i * 900, 500));
		expect(forward).toEqual(backward.reverse());
	});

	it("keeps biome weights a distribution", () => {
		for (const [x, y] of [
			[0, 0],
			[12000, 8000],
			[-9000, -15000],
			[20000, 0],
		] as const) {
			const weights = biomeWeightsAt(7, x, y);
			expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 12);
			for (const w of weights) expect(w).toBeGreaterThanOrEqual(0);
		}
	});

	it("keeps each place in its plan biome, where the seed's layout puts it", () => {
		expect(outlineShift).toBeLessThanOrEqual(1000);
		for (const seed of [7, 11, 4101])
			placesOf(seed).forEach((place, index) => {
				const plan = places[index] as (typeof places)[number];
				const weights = biomeWeightsAt(seed, place.x, place.y);
				const dominant = biomeIds[weights.indexOf(Math.max(...weights))];
				expect(dominant).toBe(biomeAt(plan.x, plan.y));
			});
	});

	it("encodes heights into the baked range", () => {
		expect(encodeHeight(range.min, range)).toBe(0);
		expect(encodeHeight(range.max, range)).toBe(65535);
		expect(encodeHeight(-1000, range)).toBe(0);
		expect(encodeHeight(1000, range)).toBe(65535);
	});
});

test("the gorge floor is shared only south of where the river enters the Ochre Steps", () => {
	const segments = waterways(7).rivers.segments;
	for (let k = 0; k < segments.length / 4; k++) {
		const x = segments[k * 4] as number;
		const y = segments[k * 4 + 1] as number;
		expect(gorgeShare(7, x, y)).toBe(y < -5000 ? 1 : 0);
	}
	expect(gorgeShare(7, -8000, -10000)).toBe(0);
});
