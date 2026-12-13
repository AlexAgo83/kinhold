import { expect, test } from "vitest";
import { biomeWeightsAt, coarseHeightAt } from "./coarse-field";
import { seaLevel } from "./island";
import { startSquareMax, startSquareMin } from "./start-square";

/** The start square has no terrain exception of its own (M-2182): it must still be a place to start, on any seed. */
test.each([11, 4101, 7])(
	"the start square of seed %i is dry, gentle and Thistlewake",
	(seed) => {
		const ford = coarseHeightAt(seed, 1030, 1030);
		expect(ford).toBeGreaterThan(20);
		expect(ford).toBeLessThan(200);
		let steepest = 0;
		let thistlewake = 0;
		let count = 0;
		for (let x = startSquareMin; x <= startSquareMax; x += 256)
			for (let y = startSquareMin; y <= startSquareMax; y += 256) {
				const height = coarseHeightAt(seed, x, y);
				expect(height).toBeGreaterThan(seaLevel + 1.5);
				steepest = Math.max(
					steepest,
					Math.abs(coarseHeightAt(seed, x + 100, y) - height) / 100,
					Math.abs(coarseHeightAt(seed, x, y + 100) - height) / 100,
				);
				thistlewake += biomeWeightsAt(seed, x, y)[3];
				count++;
			}
		expect(steepest).toBeLessThan(0.4);
		expect(thistlewake / count).toBeGreaterThan(0.5);
	},
);
