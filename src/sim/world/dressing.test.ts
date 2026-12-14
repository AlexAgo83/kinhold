import { beforeAll, expect, test } from "vitest";
import { createDressing, dressingKinds, speciesKinds } from "./dressing";
import { followBiome } from "./follow-biome";
import { waterways } from "./polylines";

/** A point of the fixed plan, where seed 7's biome layout puts it (M-2245). */
const planned = (x: number, y: number) => followBiome(7, x, y);

const dressing = createDressing(7);

// Building the rivers of a seed routes them over the ground, once; the first test to need them would pay for it.
beforeAll(() => {
	waterways(7);
	// Seed 8 is read by the seed test: its rivers and caches are built here, not inside the timed test (M-2299).
	createDressing(8).at(5800, 3000);
});

// Ground details also grow outside their own biome, so they are left out of the "own species only" checks.
const groundDetails = new Set<string>(["log", "stump", "stones", "mushroom"]);

test("a biome's own species is absent from other biomes and grows deep in its own", () => {
	// Thistlewake (round the ford and beyond it) grows its own willows and thistles, no other biome's species.
	for (const [x, y] of [
		[0, 0],
		[4096, 4096],
		[6000, 1000],
	] as const)
		for (const kind of speciesKinds) {
			const at = dressing.at(x, y)[kind];
			if (kind === "willow" || kind === "thistle") {
				expect(at).toBeGreaterThan(0.9);
				expect(at).toBeLessThanOrEqual(dressing.peak[kind]);
			} else if (
				kind === "birch" ||
				kind === "gorse" ||
				kind === "iris" ||
				kind === "heather" ||
				kind === "poppy" ||
				kind === "cornflower" ||
				groundDetails.has(kind)
			) {
				// The birch copses are patches: none at some points, never over the peak.
				expect(at).toBeLessThanOrEqual(dressing.peak[kind]);
			} else expect(at).toBeLessThan(0.05);
		}
	// Far in Saltmeadow only its own glasswort grows.
	for (const kind of speciesKinds)
		if (
			kind !== "glasswort" &&
			kind !== "reed" &&
			kind !== "statice" &&
			kind !== "marram" &&
			kind !== "iris" &&
			!groundDetails.has(kind)
		)
			expect(dressing.at(...planned(15200, -4200))[kind]).toBeLessThan(0.05);
	// Deep in Lanternfell the pines grow at least as thickly as the shared trees.
	const lantern = dressing.at(...planned(-6000, 14000));
	expect(lantern.pine).toBeGreaterThan(1.6);
	expect(lantern.pine).toBeLessThanOrEqual(dressing.peak.pine);
	expect(lantern.thorn).toBeLessThan(0.05);
	// Deep in Ochre Steps the thorn scrub is thick, the acacias a little rarer, and no pine grows.
	const ochre = dressing.at(...planned(-6000, -12000));
	expect(ochre.thorn).toBeGreaterThan(1.5);
	expect(ochre.acacia).toBeGreaterThan(0.8);
	expect(ochre.pine).toBeLessThan(0.05);
	expect(ochre.glasswort).toBeLessThan(0.05);
	// Deep in Saltmeadow the glasswort is thick and none of the other biomes' species grows.
	const salt = dressing.at(...planned(15200, -4200));
	console.log(`CHECK saltmeadow glasswort ${salt.glasswort.toFixed(2)}`);
	expect(salt.glasswort).toBeGreaterThan(1.2);
	expect(salt.glasswort).toBeLessThanOrEqual(dressing.peak.glasswort);
	expect(salt.thorn + salt.pine + salt.acacia).toBeLessThan(0.05);
});

test("a point of Thistlewake beyond the apron plants like the meadow within the patchiness", () => {
	const at = dressing.at(...planned(6000, 1000));
	for (const kind of dressingKinds) {
		expect(at[kind]).toBeGreaterThan(0.69);
		expect(at[kind]).toBeLessThan(1.31);
	}
});

test("each biome keeps its own planting deep inside it", () => {
	// Well inside Ochre Steps, Lanternfell and Saltmeadow, away from every outline.
	const ochre = dressing.at(...planned(-6000, -12000));
	const lantern = dressing.at(...planned(-6000, 14000));
	const salt = dressing.at(...planned(15200, -4200));
	expect(ochre.rock).toBeGreaterThan(1.5);
	expect(ochre.grass).toBeLessThan(0.4);
	expect(ochre.fern).toBeLessThan(0.1);
	expect(lantern.fern).toBeGreaterThan(1.4);
	expect(lantern.tree).toBeGreaterThan(1.2);
	expect(salt.flower).toBeGreaterThan(1.1);
	expect(salt.tree).toBeLessThan(0.3);
});

test("the planting moves a little at a time across the ground", () => {
	// Along a line east of the ford the weights move a little at a time: the patches are 8 m steps of a slow noise.
	let last = dressing.at(...planned(4096, 1000)).rock;
	let worst = 0;
	for (let metres = 8; metres <= 800; metres += 8) {
		const rock = dressing.at(4096 + metres, 1000).rock;
		worst = Math.max(worst, Math.abs(rock - last));
		last = rock;
	}
	expect(worst).toBeLessThan(0.1);
});

test("the planting is the same for the same seed and differs for another", () => {
	const again = createDressing(7).at(5800, 3000);
	expect(again).toEqual(dressing.at(...planned(5800, 3000)));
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

test("reeds and birches grow only inside their sub-biomes' dressing, never on the plain meadow of another biome", () => {
	// Deep in Lanternfell and Ochre Steps neither grows; Saltmeadow has no birches, Thistlewake no reeds.
	for (const [x, y] of [
		planned(-6000, 14000),
		planned(-6000, -12000),
	] as const) {
		expect(dressing.at(x, y).reed).toBeLessThan(0.05);
		expect(dressing.at(x, y).birch).toBeLessThan(0.05);
	}
	expect(dressing.at(...planned(15200, -4200)).birch).toBeLessThan(0.05);
	expect(dressing.at(0, 0).reed).toBeLessThan(0.05);
});

test("the sub-biome plants stay in their own biome and never pass the peak", () => {
	const lantern = dressing.at(...planned(-6000, 14000));
	const ochre = dressing.at(...planned(-6000, -12000));
	const salt = dressing.at(...planned(15200, -4200));
	for (const kind of ["cottongrass", "lichen", "marram", "iris"] as const) {
		expect(ochre[kind]).toBeLessThan(0.05);
		for (const at of [lantern, salt])
			expect(at[kind]).toBeLessThanOrEqual(dressing.peak[kind]);
	}
	// Cottongrass and lichen are Lanternfell's, marram and iris Saltmeadow's (and the iris Thistlewake's).
	expect(salt.cottongrass + salt.lichen).toBeLessThan(0.05);
	expect(lantern.marram + lantern.iris).toBeLessThan(0.05);
});
