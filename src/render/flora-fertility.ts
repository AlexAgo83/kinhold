/**
 * One fertility field for all the flora (M-2307, docs/design/flora-patches.md): how lush the ground is at a point,
 * from 0 (bare) to 1 (thick). Plants no longer carry a clump mask each: every plant keeps its own density as a ceiling
 * and the field decides where that ceiling is reached, so the ground reads in irregular patches that follow the
 * surroundings: richer near water and at the foot of slopes, poorer on crests, steep ground and bare earth.
 *
 * `fertility` is a pure function of a point and of the ground round it; `fertilityGrid` samples it on a coarse grid
 * over a chunk, so a chunk reads the heights and the river once, not once per candidate plant.
 */

const hash = (x: number, z: number, seed: number) => {
	let h =
		Math.imul(x | 0, 374761393) ^
		Math.imul(z | 0, 668265263) ^
		Math.imul(seed | 0, 2246822519);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const smooth = (t: number) => {
	const u = Math.min(1, Math.max(0, t));
	return u * u * (3 - 2 * u);
};

/** Value noise in 0..1 with cells of `scale` metres. */
function noise(x: number, z: number, scale: number, seed: number) {
	const gx = x / scale;
	const gz = z / scale;
	const ix = Math.floor(gx);
	const iz = Math.floor(gz);
	const fx = smooth(gx - ix);
	const fz = smooth(gz - iz);
	const a = hash(ix, iz, seed);
	const b = hash(ix + 1, iz, seed);
	const c = hash(ix, iz + 1, seed);
	const d = hash(ix + 1, iz + 1, seed);
	return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

/** What the ground round a point says about it. */
export type Surroundings = {
	/** Metres to the nearest river or stream. */
	river: number;
	/** Rise over run of the ground. */
	slope: number;
	/** How far the point stands above the ground round it, in metres (negative: a hollow or a foot of slope). */
	crest: number;
	/** The meadow share of the ground mix, 0 for bare earth, rock or sand. */
	meadow: number;
};

/** The patches themselves: three scales of noise (about 1 km, 100 m, 10 m) on a warped position, 0..1. */
export function patchiness(x: number, z: number) {
	const wx = x + 40 * (noise(x, z, 180, 5) - 0.5);
	const wz = z + 40 * (noise(x, z, 180, 6) - 0.5);
	return (
		0.45 * noise(wx, wz, 900, 1) +
		0.35 * noise(wx, wz, 90, 2) +
		0.2 * noise(wx, wz, 11, 3)
	);
}

/** How lush the ground is at a point, 0..1: the patches, lifted by water and hollows, cut by crests, slopes and bare earth. */
export function fertility(x: number, z: number, around: Surroundings) {
	const wet = Math.exp(-Math.max(0, around.river) / 70);
	const steep = Math.min(1, around.slope / 0.5);
	const crest = Math.min(1, Math.max(-1, around.crest / 5));
	const richness =
		patchiness(x, z) +
		0.3 * wet +
		0.14 * Math.max(0, -crest) -
		0.18 * Math.max(0, crest) -
		0.45 * steep -
		0.35 * (1 - Math.min(1, around.meadow));
	// Under about 0.38 the ground is bare; from 0.62 it is thick.
	return smooth((richness - 0.38) / 0.24);
}

/** A sampler of the field over one chunk: the ground is read on a grid of `cell` metres and the field is read from it. */
export function fertilityGrid(
	x0: number,
	z0: number,
	size: number,
	cell: number,
	read: (x: number, z: number) => Surroundings,
) {
	const side = Math.ceil(size / cell) + 1;
	const values = new Float32Array(side * side);
	for (let row = 0; row < side; row++)
		for (let col = 0; col < side; col++) {
			const x = x0 + col * cell;
			const z = z0 + row * cell;
			values[row * side + col] = fertility(x, z, read(x, z));
		}
	return (x: number, z: number) => {
		const u = Math.min(side - 1.0001, Math.max(0, (x - x0) / cell));
		const v = Math.min(side - 1.0001, Math.max(0, (z - z0) / cell));
		const col = Math.floor(u);
		const row = Math.floor(v);
		const fx = u - col;
		const fz = v - row;
		const at = (r: number, c: number) => values[r * side + c] as number;
		return (
			at(row, col) * (1 - fx) * (1 - fz) +
			at(row, col + 1) * fx * (1 - fz) +
			at(row + 1, col) * (1 - fx) * fz +
			at(row + 1, col + 1) * fx * fz
		);
	};
}
