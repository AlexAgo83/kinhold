import { smoothstep } from "./biome-profile";

/**
 * Rock and scree by slope and altitude (M-2184). The tile pixels carry three ground layers; the pebble layer doubles as
 * scree and rock where the ground is steep or high, and altitude wears the meadow to earth. Each biome starts its rock at
 * its own slope (a grade: 0.6 is 60 percent) and its own height; the thresholds are blended by the biome weights at the
 * lattice, so a border between two biomes blends its rock too. In the order of the plan's biome ids.
 */
export const rockSlopeStart: readonly number[] = [0.6, 3, 0.75, 1];
export const rockAltStart: readonly number[] = [500, 2000, 260, 300];
/** The grade over which a slope turns from bare earth to rock, and the metres over which a height does. */
const slopeSpan = 0.5;
const altSpan = 350;
/** How much of the rock a high place shows against a steep one, and the pebble weight a full rock lays. */
const altRock = 0.8;
export const rockBed = 0.8;
/** The share of the meadow an altitude wears to earth at most, from 0.6 of the rock height to the rock height. */
const altEarth = 0.5;

/** The share of rock at a point, from 0 to 1, given the blended thresholds, the grade of the ground and its height. */
export function rockShare(
	slopeStart: number,
	altStart: number,
	grade: number,
	height: number,
): number {
	return Math.max(
		smoothstep(slopeStart, slopeStart + slopeSpan, grade),
		altRock * smoothstep(altStart, altStart + altSpan, height),
	);
}

/** The share of the meadow that altitude wears to earth at a point, from 0 to 0.5. */
export function altitudeEarth(altStart: number, height: number): number {
	return altEarth * smoothstep(0.6 * altStart, altStart, height);
}
