import { describe, expect, it } from "vitest";
import { checksum } from "./checksum";
import {
	biomeWeightsAt,
	coarseCell,
	coarseHeightAt,
	coarseSide,
	encodeHeight,
	generateCoarseField,
	outlineShift,
	pinHeight,
} from "./coarse-field";
import { biomeAt, biomeIds, places } from "./world-plan";

const range = { min: -151.488, max: 388.142 };

describe("the coarse field", () => {
	it("covers the plan frame at 32 m", () => {
		expect(coarseCell).toBe(32);
		expect(coarseSide).toBe(1025);
	});

	it("gives the same bytes for the same seed and others for another", () => {
		const a = generateCoarseField(7, range, 32);
		const b = generateCoarseField(7, range, 32);
		expect(checksum(a.heights)).toBe(checksum(b.heights));
		expect(checksum(a.weights)).toBe(checksum(b.weights));
		const differs = [0, 4000, 9000].some(
			(x) => coarseHeightAt(7, x, 700) !== coarseHeightAt(8, x, 700),
		);
		expect(differs).toBe(true);
	});

	it("is pinned: any change of the algorithm changes these checksums", () => {
		const field = generateCoarseField(7, range, 32);
		expect(field.side).toBe(33);
		expect(checksum(field.heights)).toBe(PINNED_HEIGHTS);
		expect(checksum(field.weights)).toBe(PINNED_WEIGHTS);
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

	it("keeps each place in its plan biome despite the outline shift", () => {
		expect(outlineShift).toBeLessThanOrEqual(1000);
		for (const place of places) {
			const weights = biomeWeightsAt(7, place.x, place.y);
			const dominant = biomeIds[weights.indexOf(Math.max(...weights))];
			expect(dominant).toBe(biomeAt(place.x, place.y));
		}
	});

	it("encodes heights into the baked range", () => {
		expect(encodeHeight(range.min, range)).toBe(0);
		expect(encodeHeight(range.max, range)).toBe(65535);
		expect(encodeHeight(-1000, range)).toBe(0);
		expect(encodeHeight(1000, range)).toBe(65535);
	});

	it("pins to baked data inside the margin and to generated data at the edge", () => {
		expect(pinHeight(10, 50, 0, 1000)).toBe(10);
		expect(pinHeight(10, 50, 500, 1000)).toBe(30);
		expect(pinHeight(10, 50, 1000, 1000)).toBe(50);
		expect(pinHeight(10, 50, 5000, 1000)).toBe(50);
	});
});

const PINNED_HEIGHTS = 291161988;
const PINNED_WEIGHTS = 410616138;
