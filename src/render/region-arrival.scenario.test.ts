import { expect, test } from "vitest";
import { arrivalFits, arrivalRiverGap, chooseArrival } from "./region-arrival";
import { seeds, start, valley } from "./region-arrival-fixture";

test("every seed arrives dry, above the river and on gentle ground, the whole company with it", () => {
	const terrain = valley();
	for (const seed of seeds) {
		const at = chooseArrival(start, seed, terrain);
		expect(arrivalFits(terrain, at), `seed ${seed}`).toBe(true);
		expect(terrain.river(at.x, at.y)).toBeGreaterThanOrEqual(arrivalRiverGap);
		expect(terrain.height(at.x, at.y)).toBeGreaterThan(0);
		// Near enough the start that the ford is a short walk away.
		expect(Math.hypot(at.x - start.x, at.y - start.y)).toBeLessThanOrEqual(156);
	}
});

test("one seed always chooses the same place, and from the flow line seeds choose both banks", () => {
	const terrain = valley();
	const sides = new Set<number>();
	for (const seed of seeds) {
		const at = chooseArrival(start, seed, terrain);
		expect(chooseArrival(start, seed, terrain)).toEqual(at);
		sides.add(Math.sign(at.x));
	}
	expect(sides).toEqual(new Set([-1, 1]));
});
