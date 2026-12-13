import { expect, test } from "vitest";
import { biomeWeightsAt, coarseHeightAt } from "./coarse-field";
import { seaLevel } from "./island";
import { roadDistanceSquared, waterways } from "./polylines";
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

/** M-2183: the roads cross the start square by the ordinary routing, and the north and south tracks meet at the ford. */
test.each([11, 4101, 7])(
	"the roads cross the start square of seed %i and meet at its ford",
	(seed) => {
		const waters = waterways(seed);
		expect(roadDistanceSquared(waters, 1030, 1030)).toBeLessThan(10 * 10);
		let metres = 0;
		const segments = waters.roads.segments;
		for (let k = 0; k < segments.length / 4; k++) {
			const mx =
				((segments[k * 4] as number) + (segments[k * 4 + 2] as number)) / 2;
			const my =
				((segments[k * 4 + 1] as number) + (segments[k * 4 + 3] as number)) / 2;
			if (
				mx >= startSquareMin &&
				mx <= startSquareMax &&
				my >= startSquareMin &&
				my <= startSquareMax
			)
				metres += Math.hypot(
					(segments[k * 4 + 2] as number) - (segments[k * 4] as number),
					(segments[k * 4 + 3] as number) - (segments[k * 4 + 1] as number),
				);
		}
		expect(metres).toBeGreaterThan(8000);
	},
);
