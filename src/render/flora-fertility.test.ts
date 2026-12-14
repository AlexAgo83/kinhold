import { expect, test } from "vitest";
import { fertility, fertilityGrid, patchiness } from "./flora-fertility";

const plain = { river: 500, slope: 0.05, crest: 0, meadow: 1 };

test("the field is deterministic and stays within 0 and 1", () => {
	for (let i = 0; i < 400; i++) {
		const x = -9000 + i * 47.3;
		const z = 6000 - i * 31.1;
		const value = fertility(x, z, plain);
		expect(value).toBeGreaterThanOrEqual(0);
		expect(value).toBeLessThanOrEqual(1);
		expect(fertility(x, z, plain)).toBe(value);
		expect(patchiness(x, z)).toBeGreaterThanOrEqual(0);
		expect(patchiness(x, z)).toBeLessThanOrEqual(1);
	}
});

test("the same spot is richer by water and in a hollow than on a dry crest, and bare on steep rock", () => {
	let wetter = 0;
	let drier = 0;
	let rock = 0;
	for (let i = 0; i < 200; i++) {
		const x = 120 + i * 53;
		const z = -300 + i * 29;
		const dry = fertility(x, z, { ...plain, crest: 4 });
		const wet = fertility(x, z, { ...plain, river: 5, crest: -3 });
		if (wet > dry) wetter++;
		if (wet < dry) drier++;
		if (
			fertility(x, z, { river: 500, slope: 0.8, crest: 4, meadow: 0.05 }) < 0.02
		)
			rock++;
	}
	expect(drier).toBe(0);
	expect(wetter).toBeGreaterThan(40);
	expect(rock).toBeGreaterThan(190);
});

test("the ground reads in patches: some areas are bare, some thick, neither everywhere", () => {
	let bare = 0;
	let thick = 0;
	const total = 2500;
	for (let i = 0; i < total; i++) {
		const value = fertility((i % 50) * 31, Math.floor(i / 50) * 31, plain);
		if (value < 0.1) bare++;
		if (value > 0.9) thick++;
	}
	expect(bare / total).toBeGreaterThan(0.15);
	expect(thick / total).toBeGreaterThan(0.1);
});

test("the grid sampler follows the field and reads the ground once a node", () => {
	let reads = 0;
	const sample = fertilityGrid(0, 0, 32, 4, () => {
		reads++;
		return plain;
	});
	expect(reads).toBe(81);
	expect(Math.abs(sample(8, 12) - fertility(8, 12, plain))).toBeLessThan(0.05);
	expect(sample(8, 12)).toBe(sample(8, 12));
});
