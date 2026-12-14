import { biomeWeightsAt } from "./coarse-field";

/**
 * How each biome is lit and tinted (docs/design/biomes.md): multipliers on the ground, plant and rock
 * colours, the fog's colour and density, the sun and sky fill, and a colour grading, each at noon and at
 * dusk. `at` blends the four by the biome weights of a point and fades the whole look out over the
 * apron, so the baked square keeps the engine's own light and borders between biomes have no edge.
 * A pure function of (seed, position).
 */
export type Rgb = readonly [number, number, number];
/** A colour grading move: hue in degrees, density, saturation and exposure in Babylon's ColorCurves units. */
export type Grade = {
	hue: number;
	density: number;
	saturation: number;
	exposure: number;
};
type NoonDusk<T> = { noon: T; dusk: T };

export type BiomeLook = {
	/** How much of the biome's look applies: 0 over the baked square, 1 beyond the apron. */
	share: number;
	ground: Rgb;
	plant: Rgb;
	rock: Rgb;
	/** The fog colour the engine's own fades toward by day, and the density: (dry + add) * mul. */
	fog: NoonDusk<Rgb> & { add: number; mul: number };
	sun: NoonDusk<Rgb>;
	ambient: NoonDusk<Rgb>;
	grade: NoonDusk<Grade>;
	/** The biome weights at the point (Lanternfell, Saltmeadow, Ochre Steps, Thistlewake): the ambient fauna reads them. */
	biomes?: readonly number[];
};

type Entry = Omit<BiomeLook, "share">;

const grade = (
	hue: number,
	density: number,
	saturation: number,
	exposure: number,
): Grade => ({ hue, density, saturation, exposure });

/**
 * The operator-approved study values (v3, 2026-12-11), in the order of `biomeIds`, with Saltmeadow, Ochre Steps
 * and Thistlewake retuned toward their palettes on fresh captures (M-2002).
 */
const looks: readonly Entry[] = [
	// Lanternfell: cool, blue-grey, thick fog.
	{
		ground: [0.72, 0.72, 0.86],
		plant: [0.7, 0.88, 0.95],
		rock: [0.75, 0.85, 0.95],
		fog: {
			noon: [0.62, 0.67, 0.74],
			dusk: [0.55, 0.52, 0.66],
			add: 0.0016,
			mul: 3,
		},
		sun: { noon: [0.88, 0.95, 1.08], dusk: [0.9, 0.85, 1] },
		ambient: { noon: [0.85, 0.95, 1.1], dusk: [0.85, 0.85, 1.1] },
		grade: { noon: grade(215, 14, -15, 0), dusk: grade(255, 26, -10, 0) },
	},
	// Saltmeadow: white glare, thin haze.
	{
		ground: [1.1, 1.15, 1.9],
		plant: [1.25, 0.7, 0.65],
		rock: [1.1, 1, 0.95],
		fog: {
			noon: [0.95, 0.94, 0.9],
			dusk: [0.95, 0.7, 0.58],
			add: 0.0003,
			mul: 1.2,
		},
		sun: { noon: [1, 1.02, 1.06], dusk: [1, 0.88, 0.8] },
		ambient: { noon: [1.05, 1.05, 1], dusk: [1.05, 0.95, 0.92] },
		grade: { noon: grade(210, 4, -20, 8), dusk: grade(20, 18, -8, 4) },
	},
	// Ochre Steps: dry heat, ochre dust.
	{
		ground: [1.15, 0.9, 1.6],
		plant: [1.3, 0.92, 0.55],
		rock: [1.25, 0.8, 0.65],
		fog: {
			noon: [0.93, 0.79, 0.6],
			dusk: [0.93, 0.55, 0.34],
			add: 0.001,
			mul: 2.2,
		},
		sun: { noon: [1, 0.95, 0.85], dusk: [1, 0.8, 0.65] },
		ambient: { noon: [1.02, 0.98, 0.92], dusk: [1.05, 0.9, 0.82] },
		grade: { noon: grade(35, 6, 0, 0), dusk: grade(18, 22, 4, 0) },
	},
	// Thistlewake: the temperate green the engine was tuned on.
	{
		ground: [0.62, 0.84, 1.05],
		plant: [0.9, 1.05, 0.85],
		rock: [1, 1, 1],
		fog: { noon: [0.74, 0.83, 0.77], dusk: [0.9, 0.68, 0.5], add: 0, mul: 1 },
		sun: { noon: [1, 0.98, 0.88], dusk: [1, 0.9, 0.78] },
		ambient: { noon: [0.95, 1, 0.95], dusk: [1, 0.92, 0.9] },
		grade: { noon: grade(95, 3, 0, 0), dusk: grade(28, 22, 2, 0) },
	},
];

const mix = (weights: readonly number[], pick: (entry: Entry) => Rgb): Rgb => {
	const out = [0, 0, 0];
	for (const [id, entry] of looks.entries())
		for (let c = 0; c < 3; c++)
			out[c] =
				(out[c] as number) +
				(weights[id] as number) * (pick(entry)[c] as number);
	return out as unknown as Rgb;
};
const sum = (weights: readonly number[], pick: (entry: Entry) => number) =>
	looks.reduce(
		(total, entry, id) => total + (weights[id] as number) * pick(entry),
		0,
	);

/** A multiplier pulled toward 1 (no change) as the share falls. */
const toward = (rgb: Rgb, share: number): Rgb =>
	rgb.map((value) => 1 + share * (value - 1)) as unknown as Rgb;

/** The signed turn from one hue to another, the short way round, in (-180, 180]. */
const turn = (from: number, to: number) =>
	180 - ((((from - to + 180) % 360) + 360) % 360);

/**
 * The hues of the grading are averaged as turns from the strongest biome's hue, the short way round, so a
 * border between 215 and 30 degrees passes through neither green nor red by accident; the strength of each
 * grading weighs its hue. (No trigonometry: the simulation reads no implementation defined math.)
 */
const mixGrade = (
	weights: readonly number[],
	at: "noon" | "dusk",
	share: number,
): Grade => {
	let base = 0;
	let strongest = -1;
	for (const [id, entry] of looks.entries()) {
		const w = (weights[id] as number) * entry.grade[at].density;
		if (w > strongest) {
			strongest = w;
			base = entry.grade[at].hue;
		}
	}
	let total = 0;
	let offset = 0;
	for (const [id, entry] of looks.entries()) {
		const w = (weights[id] as number) * entry.grade[at].density;
		total += w;
		offset += w * turn(base, entry.grade[at].hue);
	}
	const hue = (((base + (total > 0 ? offset / total : 0)) % 360) + 360) % 360;
	return {
		hue,
		density: share * sum(weights, (entry) => entry.grade[at].density),
		saturation: share * sum(weights, (entry) => entry.grade[at].saturation),
		exposure: share * sum(weights, (entry) => entry.grade[at].exposure),
	};
};

/** The look of one world seed. */
export function createBiomeLook(seed: number) {
	return {
		at(x: number, y: number): BiomeLook {
			const weights = biomeWeightsAt(seed, x, y);
			// The start has no look of its own (M-2201): the biomes' look holds everywhere.
			const share = 1;
			return {
				share,
				biomes: weights,
				ground: toward(
					mix(weights, (entry) => entry.ground),
					share,
				),
				plant: toward(
					mix(weights, (entry) => entry.plant),
					share,
				),
				rock: toward(
					mix(weights, (entry) => entry.rock),
					share,
				),
				fog: {
					noon: mix(weights, (entry) => entry.fog.noon),
					dusk: mix(weights, (entry) => entry.fog.dusk),
					add: share * sum(weights, (entry) => entry.fog.add),
					mul: 1 + share * (sum(weights, (entry) => entry.fog.mul) - 1),
				},
				sun: {
					noon: toward(
						mix(weights, (entry) => entry.sun.noon),
						share,
					),
					dusk: toward(
						mix(weights, (entry) => entry.sun.dusk),
						share,
					),
				},
				ambient: {
					noon: toward(
						mix(weights, (entry) => entry.ambient.noon),
						share,
					),
					dusk: toward(
						mix(weights, (entry) => entry.ambient.dusk),
						share,
					),
				},
				grade: {
					noon: mixGrade(weights, "noon", share),
					dusk: mixGrade(weights, "dusk", share),
				},
			};
		},
	};
}

export type BiomeLooks = ReturnType<typeof createBiomeLook>;
