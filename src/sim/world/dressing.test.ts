import { expect, test } from "vitest";
import { createDressing, dressingKinds, speciesKinds } from "./dressing";

const dressing = createDressing(7);

test("the baked square and its edge plant like the meadow, exactly", () => {
	for (const [x, y] of [
		[0, 0],
		[1030, 1030],
		[-2048, 4096],
		[4096, 4096],
		[3000, -1500],
	] as const)
		for (const kind of dressingKinds) expect(dressing.at(x, y)[kind]).toBe(1);
});

test("a biome's own species is absent from the baked square and other biomes and grows deep in its own", () => {
	for (const [x, y] of [
		[0, 0],
		[4096, 4096],
		[6000, 1000],
	] as const)
		for (const kind of speciesKinds)
			expect(dressing.at(x, y)[kind]).toBeLessThan(0.05);
	// Far in Saltmeadow only its own glasswort grows.
	for (const kind of speciesKinds)
		if (kind !== "glasswort")
			expect(dressing.at(19000, -8000)[kind]).toBeLessThan(0.05);
	// Deep in Lanternfell the pines grow at least as thickly as the shared trees.
	const lantern = dressing.at(-6000, 14000);
	expect(lantern.pine).toBeGreaterThan(1.6);
	expect(lantern.pine).toBeLessThanOrEqual(dressing.peak.pine);
	expect(lantern.thorn).toBeLessThan(0.05);
	// Deep in Ochre Steps the thorn scrub is thick, the acacias a little rarer, and no pine grows.
	const ochre = dressing.at(-6000, -12000);
	expect(ochre.thorn).toBeGreaterThan(1.5);
	expect(ochre.acacia).toBeGreaterThan(0.8);
	expect(ochre.pine).toBeLessThan(0.05);
	expect(ochre.glasswort).toBeLessThan(0.05);
	// Deep in Saltmeadow the glasswort is thick and none of the other biomes' species grows.
	const salt = dressing.at(15200, -4200);
	console.log(`CHECK saltmeadow glasswort ${salt.glasswort.toFixed(2)}`);
	expect(salt.glasswort).toBeGreaterThan(1.2);
	expect(salt.glasswort).toBeLessThanOrEqual(dressing.peak.glasswort);
	expect(salt.thorn + salt.pine + salt.acacia).toBeLessThan(0.05);
});

test("a point of Thistlewake beyond the apron plants like the meadow within the patchiness", () => {
	const at = dressing.at(6000, 1000);
	for (const kind of dressingKinds) {
		expect(at[kind]).toBeGreaterThan(0.69);
		expect(at[kind]).toBeLessThan(1.31);
	}
});

test("each biome keeps its own planting deep inside it", () => {
	// Well inside Ochre Steps, Lanternfell and Saltmeadow, away from every outline.
	const ochre = dressing.at(-6000, -12000);
	const lantern = dressing.at(-6000, 14000);
	const salt = dressing.at(19000, -8000);
	expect(ochre.rock).toBeGreaterThan(1.5);
	expect(ochre.grass).toBeLessThan(0.4);
	expect(ochre.fern).toBeLessThan(0.1);
	expect(lantern.fern).toBeGreaterThan(1.4);
	expect(lantern.tree).toBeGreaterThan(1.2);
	expect(salt.flower).toBeGreaterThan(1.1);
	expect(salt.tree).toBeLessThan(0.3);
});

test("the planting meets the baked square without a step and reaches the biome's over the apron", () => {
	// Along a line from the east edge outwards the weights move a little at a time.
	let last = dressing.at(4096, 1000).rock;
	let worst = 0;
	for (let metres = 8; metres <= 800; metres += 8) {
		const rock = dressing.at(4096 + metres, 1000).rock;
		worst = Math.max(worst, Math.abs(rock - last));
		last = rock;
	}
	expect(worst).toBeLessThan(0.02);
	const next = dressing.at(4097, 1000);
	for (const kind of dressingKinds)
		expect(Math.abs(next[kind] - 1)).toBeLessThan(0.01);
});

test("the planting is the same for the same seed and differs for another", () => {
	const again = createDressing(7).at(5800, 3000);
	expect(again).toEqual(dressing.at(5800, 3000));
	const other = createDressing(8).at(5800, 3000);
	expect(other).not.toEqual(again);
});

test("no value rises above the peak the renderer sizes its candidates with", () => {
	for (let step = 0; step < 60; step++) {
		const at = dressing.at(-9000 + step * 520, -15000 + step * 530);
		for (const kind of [...dressingKinds, ...speciesKinds])
			expect(at[kind]).toBeLessThanOrEqual(dressing.peak[kind]);
	}
});
