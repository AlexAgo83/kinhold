import { describe, expect, it } from "vitest";
import { foothillFade, layoutWeights } from "./biome-layout";
import { biomeAt, biomeIds, places } from "./world-plan";

const dominant = (seed: number, x: number, y: number) => {
	const weights = layoutWeights(seed, x, y);
	return biomeIds[weights.indexOf(Math.max(...weights))];
};

describe("biome layout", () => {
	it("keeps every place in its plan biome, for any seed", () => {
		for (const seed of [1, 7, 4101, 9277, 123456789, 4000000000])
			for (const place of places)
				expect(dominant(seed, place.x, place.y)).toBe(
					biomeAt(place.x, place.y),
				);
	});

	it("leaves the whole start square to Thistlewake, whatever the seed", () => {
		for (const seed of [4101, 9277])
			for (let x = -3072; x <= 5120; x += 512)
				for (let y = -3072; y <= 5120; y += 512)
					expect(layoutWeights(seed, x, y)[3]).toBe(1);
	});

	it("sums to 1 and never goes negative", () => {
		for (const seed of [4101, 9277])
			for (let x = -9000; x < 21000; x += 1500)
				for (let y = -15000; y < 15000; y += 1500) {
					const weights = layoutWeights(seed, x, y);
					expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 12);
					for (const w of weights) expect(w).toBeGreaterThanOrEqual(0);
				}
	});

	it("draws another layout for another seed", () => {
		const row = (seed: number) =>
			Array.from(
				{ length: 30 },
				(_, i) => layoutWeights(seed, -8000 + i * 1000, 9000)[0],
			);
		expect(row(4101)).not.toEqual(row(9277));
	});

	it("blends over a wider fade for the foothills, summing to 1, and the default fade is untouched", () => {
		let wider = 0;
		for (let i = 0; i < 12; i++) {
			const x = -2000 + i * 1500;
			const narrow = layoutWeights(11, x, 7000);
			const wide = layoutWeights(11, x, 7000, foothillFade);
			expect(wide.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 9);
			expect(layoutWeights(11, x, 7000, 900)).toEqual(narrow);
			if (Math.max(...wide) < Math.max(...narrow) - 0.05) wider++;
		}
		// Along a border the wide blend is mixed where the narrow one is already one biome.
		expect(wider).toBeGreaterThan(0);
	});
});
