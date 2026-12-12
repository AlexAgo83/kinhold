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

/** Fill a row-major square grid with fractal noise, one sample of margin before its origin. */
export function fillFractalNoiseGrid(
	result: Float64Array,
	seed: number,
	layer: number,
	originX: number,
	originY: number,
	spacing: number,
	side: number,
	scale: number,
	octaves: number,
): void {
	// A grid needs distinct, exactly indexable lattice columns and rows.
	const last = Math.max(Math.abs(originX), Math.abs(originY)) + side * spacing;
	if (!Number.isSafeInteger(Math.ceil((last / scale) * 2 ** (octaves - 1)))) {
		for (let row = 0; row < side; row++) {
			const y = (originY + (row - 1) * spacing) / scale;
			for (let column = 0; column < side; column++) {
				const x = (originX + (column - 1) * spacing) / scale;
				result[row * side + column] = fractalNoise(seed, layer, x, y, octaves);
			}
		}
		return;
	}
	result.fill(0);
	const columns = new Int32Array(side);
	const blendX = new Float64Array(side);
	let weights = 0;
	let weight = 1;
	let frequency = 1;
	for (let octave = 0; octave < octaves; octave++) {
		const firstX = Math.floor(((originX - spacing) / scale) * frequency);
		const firstY = Math.floor(((originY - spacing) / scale) * frequency);
		const lastX =
			Math.floor(((originX + (side - 2) * spacing) / scale) * frequency) + 1;
		const lastY =
			Math.floor(((originY + (side - 2) * spacing) / scale) * frequency) + 1;
		const hashes = new Float64Array(lastX - firstX + 1);
		const rows = new Float64Array((lastY - firstY + 1) * side);
		for (let column = 0; column < side; column++) {
			const x = ((originX + (column - 1) * spacing) / scale) * frequency;
			const cell = Math.floor(x);
			columns[column] = cell - firstX;
			blendX[column] = quintic(x - cell);
		}
		// Adjacent samples share both the corner hashes and the horizontal blends.
		for (let row = 0; row <= lastY - firstY; row++) {
			for (let k = 0; k < hashes.length; k++)
				hashes[k] = hashUnit(
					seed,
					layer * 16 + octave,
					firstX + k,
					firstY + row,
				);
			const at = row * side;
			for (let column = 0; column < side; column++) {
				const cell = columns[column] as number;
				rows[at + column] = lerp(
					hashes[cell] as number,
					hashes[cell + 1] as number,
					blendX[column] as number,
				);
			}
		}
		for (let row = 0; row < side; row++) {
			const y = ((originY + (row - 1) * spacing) / scale) * frequency;
			const cell = Math.floor(y);
			const blendY = quintic(y - cell);
			const near = (cell - firstY) * side;
			const at = row * side;
			for (let column = 0; column < side; column++) {
				result[at + column] =
					(result[at + column] as number) +
					weight *
						lerp(
							rows[near + column] as number,
							rows[near + side + column] as number,
							blendY,
						);
			}
		}
		weights += weight;
		weight *= 0.5;
		frequency *= 2;
	}
	for (let at = 0; at < result.length; at++)
		result[at] = (result[at] as number) / weights;
}

function quintic(t: number): number {
	return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(from: number, to: number, t: number): number {
	return from + (to - from) * t;
}
