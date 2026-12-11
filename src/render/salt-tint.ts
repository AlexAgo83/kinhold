/**
 * Saltmeadow's look on the ground: a vertex colour, so the three photographic layers stay as they
 * are. The generated tile carries the salt in the alpha byte of its ground blend (see
 * src/sim/world/salt-ground.ts for the packing, which this file reads back on its own side of the
 * layer rule): 255 minus (crust * 16 + pool), each from 0 to 15, so alpha 255 is no salt at all.
 */

type Colour = [number, number, number];

/** What the pale pebble layer the crust lays is multiplied by on a full crust: the salt white of the palette (#ecebe3 at mid distance). The blue is lifted most: the ground chain it multiplies (the meadow tints and the zone colours) is yellow green, and white needs the blue back. */
const crust: readonly number[] = [1.3, 1.3, 2.5];
/** And on a full pool edge: damp grey brown. */
const damp: readonly number[] = [0.7, 0.68, 0.62];

/** The colour the ground is multiplied by, from the alpha byte at the sample. */
export function saltTint(alpha: number): Colour {
	const packed = 255 - alpha;
	if (packed <= 0) return [1, 1, 1];
	const salt = Math.floor(packed / 16) / 15;
	const pool = (packed % 16) / 15;
	return [0, 1, 2].map((i) => {
		const crusted = 1 + ((crust[i] as number) - 1) * salt;
		return crusted + ((damp[i] as number) * crusted - crusted) * pool;
	}) as Colour;
}
