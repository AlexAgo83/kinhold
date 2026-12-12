import { describe, expect, it, test } from "vitest";
import {
	biomeWeightsAt,
	coarseCell,
	coarseHeightAt,
	coarseSide,
	encodeHeight,
	gorgeShare,
	outlineShift,
	pinHeight,
} from "./coarse-field";
import { waterways } from "./polylines";
import { biomeAt, biomeIds, places } from "./world-plan";

const range = { min: -151.488, max: 388.142 };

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

test("through the Ochre Steps the river runs in a gorge whose bed falls downstream", () => {
	const seed = 7;
	const segments = waterways(seed).rivers.segments;
	let previous = Number.POSITIVE_INFINITY;
	let count = 0;
	for (let k = 0; k < segments.length / 4; k++) {
		const x = segments[k * 4] as number;
		const y = segments[k * 4 + 1] as number;
		if (y > -7000 || y < -15000) continue;
		const height = coarseHeightAt(seed, x, y);
		// The bed starts at 78 m at y -5000 and falls 3 m a kilometre; the valley sinks it 6 m more.
		expect(height).toBeLessThanOrEqual(78 - 0.003 * (-5000 - y) + 1e-9);
		// Downstream is south: the river never climbs more than the detail noise of a step allows.
		if (y < previous) count++;
		previous = y;
	}
	expect(count).toBeGreaterThan(10);
	// The walls: 300 m beside the river the mesas stand well above the bed.
	let k = 0;
	while ((segments[k * 4 + 1] as number) > -10000) k++;
	const x = segments[k * 4] as number;
	const y = segments[k * 4 + 1] as number;
	expect(coarseHeightAt(seed, x + 300, y)).toBeGreaterThan(
		coarseHeightAt(seed, x, y) + 20,
	);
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
