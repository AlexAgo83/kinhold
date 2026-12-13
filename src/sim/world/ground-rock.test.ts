import { describe, expect, it } from "vitest";
import {
	altitudeEarth,
	rockAltStart,
	rockBed,
	rockShare,
	rockSlopeStart,
} from "./ground-rock";

describe("rock and scree", () => {
	it("is none on gentle low ground and full on a cliff", () => {
		expect(rockShare(0.6, 500, 0.1, 100)).toBe(0);
		expect(rockShare(0.6, 500, 1.4, 100)).toBe(1);
	});

	it("grows with the slope and with the height, never falling", () => {
		let before = 0;
		for (let grade = 0; grade <= 2; grade += 0.05) {
			const share = rockShare(0.6, 500, grade, 0);
			expect(share).toBeGreaterThanOrEqual(before);
			before = share;
		}
		before = 0;
		for (let height = 0; height <= 1400; height += 25) {
			const share = rockShare(0.6, 500, 0, height);
			expect(share).toBeGreaterThanOrEqual(before);
			before = share;
		}
		expect(before).toBeCloseTo(0.8, 9);
	});

	it("never shows on Saltmeadow ground, flat or steep within reason", () => {
		const [, slope = 0] = rockSlopeStart;
		const [, height = 0] = rockAltStart;
		expect(rockShare(slope, height, 1.5, 100)).toBe(0);
		expect(altitudeEarth(height, 100)).toBe(0);
	});

	it("wears the meadow to earth with altitude, by half at most", () => {
		expect(altitudeEarth(500, 200)).toBe(0);
		expect(altitudeEarth(500, 1400)).toBeCloseTo(0.5, 9);
		expect(rockBed).toBeLessThanOrEqual(1);
	});
});
