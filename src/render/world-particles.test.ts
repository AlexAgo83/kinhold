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

test("the birds and butterflies follow the biome: crows in Lanternfell, gulls on the salt meadow, vultures on the steps", async () => {
	const { blendKinds } = await import("./world-particles");
	const kinds = [
		{ colours: ["#000000", "#000000"], size: [1, 1] },
		{ colours: ["#ffffff", "#ffffff"], size: [3, 3] },
	] as const;
	const pick = (...w: number[]) =>
		blendKinds(
			kinds.map((k) => ({
				colours: [...k.colours],
				size: [...k.size],
			})) as never,
			w,
		);
	expect(pick(1, 0).colours[0]).toBe("#000000");
	expect(pick(0, 1).colours[0]).toBe("#ffffff");
	expect(pick(1, 1).colours[0]).toBe("#808080");
	expect(pick(1, 1).size[0]).toBe(2);
	// Unknown weights fall back to the first kind.
	expect(blendKinds(kinds as never).colours[0]).toBe("#000000");
});

test("butterflies fly by day in calm air, not at night or in a gale", () => {
	expect(
		particleLevels(12, { direction: 0, strength: 0.1 }).butterflies,
	).toBeGreaterThan(0.5);
	expect(particleLevels(22, { direction: 0, strength: 0.1 }).butterflies).toBe(
		0,
	);
	expect(particleLevels(12, { direction: 0, strength: 0.9 }).butterflies).toBe(
		0,
	);
});
