import { expect, test } from "vitest";
import { particleCaps, particleLevels } from "./world-particles";

test("the low preset and reduced motion have no particles; medium half of high", () => {
	expect(Object.values(particleCaps("low", false)).every((n) => n === 0)).toBe(
		true,
	);
	expect(Object.values(particleCaps("high", true)).every((n) => n === 0)).toBe(
		true,
	);
	const high = particleCaps("high", false);
	const medium = particleCaps("medium", false);
	for (const kind of Object.keys(high) as (keyof typeof high)[])
		expect(medium[kind]).toBe(Math.floor(high[kind] / 2));
	expect(Object.values(high).reduce((a, b) => a + b)).toBeLessThanOrEqual(250);
});

test("pollen by day, fireflies after dusk, leaves only on a strong wind", () => {
	const calm = { direction: 0, strength: 0.2 };
	expect(particleLevels(12, calm)).toMatchObject({ fireflies: 0, leaves: 0 });
	expect(particleLevels(12, calm).pollen).toBeGreaterThan(0);
	expect(particleLevels(22, calm)).toMatchObject({
		pollen: 0,
		dust: 0,
		birds: 0,
	});
	expect(particleLevels(22, calm).fireflies).toBeGreaterThan(0);
	expect(
		particleLevels(12, { direction: 0, strength: 0.9 }).leaves,
	).toBeGreaterThan(0.5);
});
