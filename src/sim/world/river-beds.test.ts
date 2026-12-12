import { expect, test } from "vitest";
import { coarseHeightAt, nearLake, riverBeds } from "./coarse-field";
import { fade, riverSegments, waterways } from "./polylines";

const seeds = [1, 7, 12345];

test("the bed of every river only falls downstream", () => {
	for (const seed of seeds) {
		const { start, end } = riverBeds(seed);
		for (let k = 0; k < start.length; k++) {
			expect(end[k]).toBeLessThanOrEqual(start[k] as number);
			if (k > 0 && end[k - 1] === start[k])
				expect(start[k]).toBeLessThanOrEqual(end[k - 1] as number);
		}
	}
});

test("the ground on a river's line never rises downstream, away from the start square", () => {
	for (const seed of seeds) {
		const segments = riverSegments(waterways(seed));
		let last = Number.POSITIVE_INFINITY;
		let continued = false;
		let climbs = 0;
		let samples = 0;
		for (let k = 0; k < segments.length / 4; k++) {
			const ax = segments[k * 4] as number;
			const ay = segments[k * 4 + 1] as number;
			const bx = segments[k * 4 + 2] as number;
			const by = segments[k * 4 + 3] as number;
			if (!continued || segments[k * 4 - 2] !== ax)
				last = Number.POSITIVE_INFINITY;
			continued = true;
			for (const t of [0, 0.5, 1]) {
				const x = ax + (bx - ax) * t;
				const y = ay + (by - ay) * t;
				if (fade(x, y) < 1 || nearLake(x, y)) {
					last = Number.POSITIVE_INFINITY;
					continue;
				}
				const height = coarseHeightAt(seed, x, y);
				samples++;
				if (height > last + 0.5) climbs++;
				last = Math.min(last, height);
			}
		}
		expect(samples).toBeGreaterThan(100);
		expect(climbs).toBe(0);
	}
});
