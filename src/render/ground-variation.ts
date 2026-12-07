import { seeded } from "./terrain";

/** Smooth value noise in [0, 1], for macro tint and patches. */
export function groundNoise(x: number, z: number, scale: number, seed: number) {
	const gx = Math.floor(x / scale);
	const gz = Math.floor(z / scale);
	const fx = x / scale - gx;
	const fz = z / scale - gz;
	const sx = fx * fx * (3 - 2 * fx);
	const sz = fz * fz * (3 - 2 * fz);
	const at = (i: number, j: number) => seeded(gx + i, gz + j, seed);
	const top = at(0, 0) + (at(1, 0) - at(0, 0)) * sx;
	const bottom = at(0, 1) + (at(1, 1) - at(0, 1)) * sx;
	return top + (bottom - top) * sz;
}

const smooth = (low: number, high: number, value: number) => {
	const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
	return t * t * (3 - 2 * t);
};

/** Patches over the meadow: the colour each multiplies the ground by, where its noise peaks, and how wide it runs (metres). */
// Dry grass, bare earth, moss.
const patches = [
	{ tint: [1.08, 1, 0.74], scale: 14, seed: 21 },
	{ tint: [0.9, 0.82, 0.74], scale: 9, seed: 22 },
	{ tint: [0.8, 0.9, 0.76], scale: 11, seed: 23 },
] as const;
const patchFrom = 0.62;
const patchFull = 0.82;

/** The colour the ground at (x, z) is multiplied by to break repetition: the strongest patch there, if any. Seeded, so the same every frame and every load. */
export function groundPatches(x: number, z: number): [number, number, number] {
	let strongest = 0;
	let tint: readonly number[] = [1, 1, 1];
	for (const patch of patches) {
		const weight = smooth(
			patchFrom,
			patchFull,
			groundNoise(
				x + patch.seed * 13.7,
				z - patch.seed * 7.3,
				patch.scale,
				patch.seed,
			),
		);
		if (weight > strongest) {
			strongest = weight;
			tint = patch.tint;
		}
	}
	const [r = 1, g = 1, b = 1] = tint.map(
		(value) => 1 + (value - 1) * strongest,
	);
	return [r, g, b];
}
