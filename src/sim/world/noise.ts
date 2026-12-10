import { hashUnit } from "./hash";

/**
 * Value noise on an integer lattice, in [0, 1). Lattice values come from the stateless hash and the
 * blend between them is a polynomial (quintic smoothstep), so only exact IEEE 754 operations
 * (add, subtract, multiply, floor) are involved and every engine gives the same bits.
 */
export function valueNoise(
	seed: number,
	layer: number,
	x: number,
	y: number,
): number {
	const cellX = Math.floor(x);
	const cellY = Math.floor(y);
	const blendX = quintic(x - cellX);
	const blendY = quintic(y - cellY);
	const near = lerp(
		hashUnit(seed, layer, cellX, cellY),
		hashUnit(seed, layer, cellX + 1, cellY),
		blendX,
	);
	const far = lerp(
		hashUnit(seed, layer, cellX, cellY + 1),
		hashUnit(seed, layer, cellX + 1, cellY + 1),
		blendX,
	);
	return lerp(near, far, blendY);
}

/**
 * Fractal noise in [0, 1): the sum of `octaves` value noises, each at twice the frequency and half
 * the weight of the one before, normalised by the total weight. Each octave draws from its own
 * hash layer (`layer * 16 + octave`), so octaves do not repeat each other.
 */
export function fractalNoise(
	seed: number,
	layer: number,
	x: number,
	y: number,
	octaves: number,
): number {
	let total = 0;
	let weight = 1;
	let weights = 0;
	let frequency = 1;
	for (let octave = 0; octave < octaves; octave++) {
		total +=
			weight *
			valueNoise(seed, layer * 16 + octave, x * frequency, y * frequency);
		weights += weight;
		weight *= 0.5;
		frequency *= 2;
	}
	return total / weights;
}

function quintic(t: number): number {
	return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(from: number, to: number, t: number): number {
	return from + (to - from) * t;
}
