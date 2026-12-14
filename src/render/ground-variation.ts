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
	return mix([1, 1, 1], tint, strongest);
}

type Colour = [number, number, number];
const mix = (from: readonly number[], to: readonly number[], t: number) =>
	from.map((value, i) => value + ((to[i] as number) - value) * t) as Colour;
const times = (a: Colour, b: readonly number[]): Colour => [
	a[0] * (b[0] as number),
	a[1] * (b[1] as number),
	a[2] * (b[2] as number),
];

/** How the relief reads at a point: rise per metre, how far it sits below its surroundings (m), and whether water is near. */
export type Relief = { slope: number; hollow: number; wet: number };

/** Hollows are measured against the ground this far around, in metres. */
const hollowRadius = 6;
/** Water within this distance (m) of the river's centre line greens the ground. */
const wetReach = 14;

export function groundRelief(
	x: number,
	z: number,
	height: (x: number, z: number) => number,
	water?: (x: number, z: number) => number,
): Relief {
	const here = height(x, z);
	const slope =
		Math.hypot(
			height(x + 1, z) - height(x - 1, z),
			height(x, z + 1) - height(x, z - 1),
		) / 2;
	const r = hollowRadius;
	const around =
		(height(x + r, z) +
			height(x - r, z) +
			height(x, z + r) +
			height(x, z - r)) /
		4;
	const wet = water ? 1 - smooth(wetReach * 0.4, wetReach, water(x, z)) : 0;
	return { slope, hollow: around - here, wet };
}

// Relief tints: bare rock and earth on steep ground, moss in hollows and by water, lush grass on the flat.
const rock = [0.78, 0.74, 0.7];
const moss = [0.74, 0.88, 0.7];
const lush = [0.93, 1.05, 0.86];
// Large dry and green zones (m), and the fine grain that breaks a flat colour.
const zoneScale = 140;
const dryZone = [1.06, 1.01, 0.82];
const greenZone = [0.92, 1.02, 0.9];
const grainScale = 2.5;
const grain = 0.05;

/** What the relief alone asks for: rock on slopes, moss in hollows and by water, lush grass where it is flat. */
export function reliefTint({ slope, hollow, wet }: Relief): Colour {
	const steep = smooth(0.35, 0.75, slope);
	const damp = Math.max(smooth(0.15, 0.8, hollow), wet);
	const flat = 1 - smooth(0.05, 0.18, slope);
	let tint: Colour = mix([1, 1, 1], lush, flat * (1 - damp) * 0.8);
	tint = mix(tint, moss, damp * (1 - steep));
	return mix(tint, rock, steep);
}

/**
 * The mean brightness of the pebble photograph (assets/ford/ground/bed-diff.jpg, measured 165, 157, 137 of 255), the
 * least albedo a stone slope should keep, and the most the colour multipliers are lifted to reach it. Scree (the pebble
 * layer on a steep face) stacks the relief's rock tint, the zone and patch tints, the grain and Lanternfell's cool
 * ground multiplier over a photograph that is already stone: the product came to a luminance of about 0.27, which
 * the shade of a face turned from the sun takes to black.
 */
const stonePhoto: Colour = [0.647, 0.616, 0.537];
export const stoneFloor = 0.42;
const stoneLiftMax = 1.9;

const luminance = (c: readonly number[]) =>
	0.2126 * (c[0] as number) +
	0.7152 * (c[1] as number) +
	0.0722 * (c[2] as number);

/** The luminance a vertex colour gives the pebble photograph. */
export function stoneAlbedo(colour: readonly number[]) {
	return luminance(times(colour as Colour, stonePhoto));
}

/**
 * The vertex colour lifted so stone on a steep face keeps `stoneFloor`: `pebble` is the blend map's pebble weight (0 to
 * 1) and `slope` the rise per metre. Ground that is not stone, flat, or already bright enough is returned as it is.
 */
export function stoneLift(
	colour: readonly [number, number, number],
	pebble: number,
	slope: number,
): Colour {
	const weight = pebble * smooth(0.25, 0.6, slope);
	const albedo = stoneAlbedo(colour);
	if (weight <= 0 || albedo >= stoneFloor) return [...colour];
	const gain = 1 + (Math.min(stoneFloor / albedo, stoneLiftMax) - 1) * weight;
	return [colour[0] * gain, colour[1] * gain, colour[2] * gain];
}

/** The relief tint is read on a 3 by 3 grid around the point, this far apart (m). */
const reliefBlur = 8;

/**
 * The relief tint averaged over a small grid: its slope, hollow and water thresholds are narrow, so read at one
 * point they drew a hard colour line along a contour of the ground. Averaged, the same change spreads over a few metres.
 */
export function softReliefTint(
	x: number,
	z: number,
	height: (x: number, z: number) => number,
	water?: (x: number, z: number) => number,
): Colour {
	const sum = [0, 0, 0];
	for (const dx of [-reliefBlur, 0, reliefBlur])
		for (const dz of [-reliefBlur, 0, reliefBlur]) {
			const tint = reliefTint(groundRelief(x + dx, z + dz, height, water));
			sum[0] = (sum[0] as number) + tint[0];
			sum[1] = (sum[1] as number) + tint[1];
			sum[2] = (sum[2] as number) + tint[2];
		}
	return [
		(sum[0] as number) / 9,
		(sum[1] as number) / 9,
		(sum[2] as number) / 9,
	];
}

/** The full colour over the ground photographs: large zones, relief, medium patches, then fine grain, all from fixed seeds. */
export function groundSurface(
	x: number,
	z: number,
	height: (x: number, z: number) => number,
	water?: (x: number, z: number) => number,
): Colour {
	const zone = mix(
		greenZone,
		dryZone,
		smooth(0.3, 0.7, groundNoise(x, z, zoneScale, 31)),
	);
	const fine = 1 + grain * (groundNoise(x, z, grainScale, 32) * 2 - 1);
	return times(
		times(
			times(zone, softReliefTint(x, z, height, water)),
			groundPatches(x, z),
		),
		[fine, fine, fine],
	);
}

export type DetailKind = "pebble" | "tuft" | "flower" | "leaf";
/** Instances per square metre where a detail is fully at home, and how its home reads from the relief. */
const details: Record<
	DetailKind,
	{ density: number; seed: number; where: (relief: Relief) => number }
> = {
	pebble: {
		density: 0.1,
		seed: 41,
		where: ({ slope, wet }) =>
			Math.max(smooth(0.25, 0.7, slope), wet * 0.6, 0.06),
	},
	tuft: {
		density: 0.12,
		seed: 42,
		where: ({ slope, hollow, wet }) =>
			(1 - smooth(0.08, 0.3, slope)) *
			(1 - Math.max(smooth(0.15, 0.8, hollow), wet)),
	},
	flower: {
		density: 0.05,
		seed: 43,
		where: ({ slope, wet }) => (1 - smooth(0.05, 0.2, slope)) * (1 - wet) * 0.7,
	},
	leaf: {
		density: 0.06,
		seed: 44,
		where: ({ slope, hollow, wet }) =>
			(1 - smooth(0.3, 0.6, slope)) *
			Math.max(smooth(0.1, 0.6, hollow), wet * 0.5, 0.12),
	},
};
export const detailKinds = Object.keys(details) as DetailKind[];
/** Side of the square (m) over which details share one reading of the relief. */
const reliefCell = 4;
/** Nothing is placed this close to the river's centre line: it is under water. */
const dryFrom = 6.5;

/**
 * Where each surface detail sits on a square of ground, as x, y, z, turn and size per instance.
 * Seeded by the square's corner, so the same square gets the same details every time.
 */
export function placeDetails(
	x0: number,
	z0: number,
	side: number,
	share: number,
	height: (x: number, z: number) => number,
	water?: (x: number, z: number) => number,
) {
	const placed = {} as Record<DetailKind, number[]>;
	const cx = Math.round(x0);
	const cz = Math.round(z0);
	// The relief and the water are read once per cell, not once per try: placing stays cheap at any density.
	const across = Math.ceil(side / reliefCell);
	const cells = new Map<number, (Relief & { dry: boolean }) | undefined>();
	const cellAt = (x: number, z: number) => {
		const col = Math.min(across - 1, Math.floor((x - x0) / reliefCell));
		const row = Math.min(across - 1, Math.floor((z - z0) / reliefCell));
		const key = row * across + col;
		if (!cells.has(key)) {
			const mx = x0 + (col + 0.5) * reliefCell;
			const mz = z0 + (row + 0.5) * reliefCell;
			cells.set(key, {
				...groundRelief(mx, mz, height, water),
				dry: !water || water(mx, mz) >= dryFrom,
			});
		}
		return cells.get(key) as Relief & { dry: boolean };
	};
	for (const kind of detailKinds) {
		const { density, seed, where } = details[kind];
		const out: number[] = [];
		const tries = Math.floor(density * side * side * share);
		for (let i = 0; i < tries; i++) {
			const x = x0 + seeded(cx + i, cz, seed) * side;
			const z = z0 + seeded(cx, cz + i, seed + 100) * side;
			const cell = cellAt(x, z);
			if (!cell.dry || seeded(cx + i, cz + i, seed + 200) > where(cell))
				continue;
			const turn = seeded(i, cx + cz, seed + 300);
			out.push(x, height(x, z), z, turn * Math.PI * 2, 1.4 + 1.2 * turn);
		}
		placed[kind] = out;
	}
	return placed;
}
