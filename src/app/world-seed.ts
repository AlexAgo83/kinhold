/** The world seed of a save that has none: the Broad every game had before saves kept a seed. */
export const defaultWorldSeed = 1;

const seedCount = 2 ** 32;

/** A world seed the generator takes: a whole number from 0 to 2^32 - 1, as the studio's seed field allows. */
export const isWorldSeed = (value: unknown): value is number =>
	typeof value === "number" &&
	Number.isInteger(value) &&
	value >= 0 &&
	value < seedCount;

/**
 * A new game's world seed: drawn once, kept in the save and put back on loading. The plan of the world is the same
 * for every seed; the fine relief and the courses of rivers and roads change. A browser test can pin it.
 */
export function drawWorldSeed(random: () => number = Math.random): number {
	const pinned = globalThis.window?.kinfallTestClock?.worldSeed;
	return isWorldSeed(pinned) ? pinned : Math.floor(random() * seedCount);
}
