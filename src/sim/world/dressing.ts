import { smoothstep } from "./biome-profile";
import { biomeWeightsAt } from "./coarse-field";
import { valueNoise } from "./noise";
import {
	riverDistanceSquared,
	roadDistanceSquared,
	waterways,
} from "./polylines";
import { startBlend, startSquareDistance } from "./start-square";
import { standingWater } from "./waters";

/**
 * L3 of the procedural Broad: how thickly each kind of plant grows at a point (world-generation.md,
 * "Dressing"). The renderer scatters plants from the position alone, with the density of Thistlewake's
 * meadow; this module only says how much more or less of each kind a point takes, from its biome, a
 * slow seeded patchiness and its distance from the baked square, so generated ground beyond the baked
 * square is dressed like the place it is and meets the baked planting without a wall. Everything is a
 * pure function of (seed, position).
 */
export const dressingKinds = [
	"grass",
	"flower",
	"weed",
	"fern",
	"shrub",
	"rock",
	"wood",
	"tree",
] as const;
/**
 * Plants that belong to one biome only: unlike the kinds above, which are 1 over the start square, a species
 * grows only as far as its biome reaches. The other biomes' species are 0 in the start square; Thistlewake's
 * own (willow and thistle) grow there too, the square being Thistlewake.
 */
export const speciesKinds = [
	"pine",
	"thorn",
	"acacia",
	"glasswort",
	"willow",
	"thistle",
] as const;
/** The species that grow in the start square as well, at their biome's full planting. */
const startSpecies: ReadonlySet<SpeciesKind> = new Set(["willow", "thistle"]);
type SharedKind = (typeof dressingKinds)[number];
export type SpeciesKind = (typeof speciesKinds)[number];
export type DressingKind = SharedKind | SpeciesKind;
type DressingWeights = Record<DressingKind, number>;
type SharedWeights = Record<SharedKind, number>;

export type Dressing = {
	/**
	 * The multiplier of each kind at a point: 1 is Thistlewake's meadow planting, which the baked square
	 * and the ground right next to it have, 0 is none.
	 */
	at(x: number, y: number): DressingWeights;
	/** The largest value `at` can return for each kind: the renderer sizes its candidate count with it. */
	peak: DressingWeights;
	/** Where no plant grows on generated ground: a river channel or a road bed. */
	blocked(x: number, y: number): boolean;
	/**
	 * Metres to the line of the nearest river of the plan's waterways (the start square's own river is the
	 * renderer's site river): a willow grows only near one.
	 */
	riverDistance(x: number, y: number): number;
};

const row = (
	grass: number,
	flower: number,
	weed: number,
	fern: number,
	shrub: number,
	rock: number,
	wood: number,
	tree: number,
): SharedWeights => ({
	grass,
	flower,
	weed,
	fern,
	shrub,
	rock,
	wood,
	tree,
});

/**
 * The planting of each biome against the meadow, in the order of `biomeIds`: the Lanternfell highland
 * is ferny and wooded, the Saltmeadow a flat bloom of flowers and weeds with few trees, the Ochre
 * Steps bare stone and dead wood with little green.
 */
const profiles: readonly SharedWeights[] = [
	row(0.8, 0.7, 0.6, 2.2, 1.6, 1.3, 1.2, 1.9),
	row(1.1, 1.6, 1.6, 0.2, 0.4, 0.5, 0.3, 0.15),
	row(0.2, 0.15, 0.8, 0, 0.5, 2.6, 2.4, 0.12),
	row(1, 1, 1, 1, 1, 1, 1, 1),
];

/** How thickly each species grows deep in each biome, in the order of `biomeIds`. */
const species: Record<SpeciesKind, readonly number[]> = {
	// Lanternfell's pine forest.
	pine: [2.4, 0, 0, 0],
	// Ochre Steps' thorn scrub, and its rare acacias.
	thorn: [0, 0, 2.2, 0],
	acacia: [0, 0, 1.2, 0],
	// Saltmeadow's glasswort tufts.
	glasswort: [0, 2.2, 0, 0],
	// Thistlewake's willows (along its rivers only, see `riverDistance`) and its thistles in the grass.
	willow: [0, 0, 0, 1.6],
	thistle: [0, 0, 0, 1.4],
};

/** The patchiness runs between these multipliers, in cells of `patchSize` metres. */
const patchLow = 0.7;
const patchHigh = 1.3;
const patchSize = 220;
const layerPatch = 90;

/** How near a river's or a road's line a plant may stand, in metres. */
const riverClear = 10;
const roadClear = 3.5;

const noSpecies = () =>
	Object.fromEntries(speciesKinds.map((kind) => [kind, 0])) as Record<
		SpeciesKind,
		number
	>;

const peakOf = (): DressingWeights => {
	const peak = { ...row(0, 0, 0, 0, 0, 0, 0, 0), ...noSpecies() };
	for (const kind of dressingKinds)
		for (const profile of profiles)
			peak[kind] = Math.max(peak[kind], profile[kind] * patchHigh);
	for (const kind of speciesKinds)
		peak[kind] = Math.max(...species[kind]) * patchHigh;
	return peak;
};

/** The dressing of one world seed. */
export function createDressing(seed: number): Dressing {
	const peak = peakOf();
	// The waterways of a seed are built on first use: the planting alone does not need them.
	let waters: ReturnType<typeof waterways> | undefined;
	return {
		peak,
		at(x, y) {
			const biome = biomeWeightsAt(seed, x, y);
			const reach = smoothstep(0, startBlend, startSquareDistance(x, y));
			const patch = (index: number) =>
				patchLow +
				(patchHigh - patchLow) *
					valueNoise(seed, layerPatch + index, x / patchSize, y / patchSize);
			const out = { ...row(1, 1, 1, 1, 1, 1, 1, 1), ...noSpecies() };
			for (const [index, kind] of dressingKinds.entries()) {
				let planting = 0;
				for (let id = 0; id < profiles.length; id++)
					planting +=
						(biome[id] as number) * (profiles[id] as SharedWeights)[kind];
				out[kind] = 1 + reach * (planting * patch(index) - 1);
			}
			for (const [index, kind] of speciesKinds.entries()) {
				let planting = 0;
				for (let id = 0; id < species[kind].length; id++)
					planting += (biome[id] as number) * (species[kind][id] as number);
				out[kind] =
					(startSpecies.has(kind) ? 1 : reach) *
					planting *
					patch(dressingKinds.length + index);
			}
			return out;
		},
		blocked(x, y) {
			// The start square plants by its own river (the start river), not by the plan's waterways.
			if (startSquareDistance(x, y) === 0) return false;
			if (standingWater(seed, x, y)) return true;
			waters ??= waterways(seed);
			return (
				riverDistanceSquared(waters, x, y) < riverClear * riverClear ||
				roadDistanceSquared(waters, x, y) < roadClear * roadClear
			);
		},
		riverDistance(x, y) {
			waters ??= waterways(seed);
			return Math.sqrt(riverDistanceSquared(waters, x, y));
		},
	};
}
