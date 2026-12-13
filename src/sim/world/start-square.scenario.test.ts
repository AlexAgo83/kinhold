import { expect, test } from "vitest";
import { roadDistanceSquared, waterways } from "./polylines";

/** The ground round the ford, in metres (the square the start was once baked on). */
const startSquareMin = -2048;
const startSquareMax = 4096;

/** M-2183: the roads cross the start square by the ordinary routing, and the north and south tracks meet at the ford. */
test.each([11, 4101, 7])(
	"the roads cross the ground round the ford of seed %i and meet at the ford",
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
