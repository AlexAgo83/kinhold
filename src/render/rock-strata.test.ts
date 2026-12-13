import { describe, expect, it } from "vitest";
import { course, courseThickness, strata } from "./rock-strata";

describe("rock strata", () => {
	it("leaves ground without rock alone", () => {
		expect(strata([0.7, 0.3, 0.05], 120, 10, 20)).toEqual([0.7, 0.3, 0.05]);
	});

	it("keeps the weights summing to the same total", () => {
		for (let h = 0; h < 40; h += 0.7) {
			const [m, e, p] = strata([0.1, 0.1, 0.8], h, 300, -200);
			expect(m + e + p).toBeCloseTo(1, 10);
			expect(p).toBeGreaterThan(0.3);
		}
	});

	it("alternates dark and pale courses with the altitude", () => {
		const seen = new Set<string>();
		for (let h = 0; h < courseThickness * 2; h += 0.25)
			seen.add(course(h, 0, 0) > 0.5 ? "pale" : "dark");
		expect(seen.size).toBe(2);
	});

	it("is level across the ground: same height, same course nearby", () => {
		expect(Math.abs(course(50, 100, 100) - course(50, 101, 100))).toBeLessThan(
			0.05,
		);
	});
});
