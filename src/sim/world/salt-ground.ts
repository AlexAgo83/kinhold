/**
 * The salt of a ground sample, packed in the alpha byte of the ground blend (docs/design/biomes.md).
 *
 * The three colour bytes are the weights of the three photographic ground layers and have no room
 * for a fourth layer, so the alpha byte, which the ground shader never reads, carries two small
 * numbers: how much white salt crust the sample wears and how much damp pool edge. Alpha 255 means
 * neither, which is every sample outside Saltmeadow, so those tiles stay byte for byte what they
 * were. The renderer unpacks the byte on its own side of the layer rule (src/render/salt-tint.ts).
 */

/** Steps of each number: the byte is 255 minus (crust * 16 + pool), each from 0 to 15. */
const steps = 15;

function step(share: number): number {
	const clamped = share <= 0 ? 0 : share >= 1 ? 1 : share;
	return Math.floor(clamped * steps + 0.5);
}

/** The alpha byte for a crust share and a pool share, each from 0 to 1. */
export function packSalt(crust: number, pool: number): number {
	return 255 - (step(crust) * 16 + step(pool));
}
