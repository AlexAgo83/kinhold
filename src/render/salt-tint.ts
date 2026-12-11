/**
 * Saltmeadow's look on the ground: a vertex colour, so the three photographic layers stay as they
 * are. The generated tile carries the salt in the alpha byte of its ground blend (see
 * src/sim/world/salt-ground.ts for the packing, which this file reads back on its own side of the
 * layer rule): 255 minus (crust * 16 + pool), each from 0 to 15, so alpha 255 is no salt at all.
 */

type Colour = [number, number, number];

/** What the pale pebble layer the crust lays is multiplied by on a full crust: the salt white of the palette (#ecebe3 at mid distance). The blue is lifted most: the ground chain it multiplies (the meadow tints and the zone colours) is yellow green, and the noon light is yellow, so white needs the blue back. */
const crust: readonly [number, number, number] = [1.3, 1.3, 2.5];
/** And on a full pool edge: damp grey brown. */
const damp: readonly [number, number, number] = [0.7, 0.68, 0.62];
/** The blue lift never goes below the red and green lift: salt stays a pale white, never a warm one. */
const floorLift = 1.3;

/**
 * How much of the noon blue lift the salt keeps under the light there is now, from 0 to 1. The lift is there to
 * cancel the warm light of a sunlit day; under moonlight the light is cool already, and the same lift paints the salt
 * a saturated blue. `cooling` is how much cooler the light on the ground is than at noon (1 at noon, above 1 when the
 * light is bluer): the lift follows it down, by `share` of the way to a neutral white.
 */
export const saltScale = (cooling: number, share = 0.35) =>
	Math.min(1, Math.max(floorLift / crust[2], cooling ** -share));

/** The blue the crust multiplies the ground by, at a `scale` of the noon lift. */
const crustBlue = (scale: number) => Math.max(floorLift, crust[2] * scale);

/** What the crust and the pool of an alpha byte are, each from 0 (none) to 1 (full). */
export function saltWeights(alpha: number) {
	const packed = 255 - alpha;
	if (packed <= 0) return undefined;
	return { salt: Math.floor(packed / 16) / 15, pool: (packed % 16) / 15 };
}

/** The colour the ground is multiplied by, from the alpha byte at the sample, at a `scale` of the noon blue lift. */
export function saltTint(alpha: number, scale = 1): Colour {
	const weights = saltWeights(alpha);
	if (!weights) return [1, 1, 1];
	const { salt, pool } = weights;
	return [0, 1, 2].map((i) => {
		const full = i === 2 ? crustBlue(scale) : (crust[i] as number);
		const crusted = 1 + (full - 1) * salt;
		return crusted + ((damp[i] as number) * crusted - crusted) * pool;
	}) as Colour;
}
