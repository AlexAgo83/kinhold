import { apronReach, borderPoint } from "./baked-border";
import { smoothstep } from "./biome-profile";
import { biomeWeightsAt } from "./coarse-field";
import { valueNoise } from "./noise";
import {
	riverDistanceSquared,
	roadDistanceSquared,
	waterways,
} from "./polylines";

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
export type DressingKind = (typeof dressingKinds)[number];
export type DressingWeights = Record<DressingKind, number>;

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
): DressingWeights => ({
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
const profiles: readonly DressingWeights[] = [
	row(0.8, 0.7, 0.6, 2.2, 1.6, 1.3, 1.2, 1.9),
	row(1.1, 1.6, 1.6, 0.2, 0.4, 0.5, 0.3, 0.15),
	row(0.2, 0.15, 0.8, 0, 0.5, 2.6, 2.4, 0.12),
	row(1, 1, 1, 1, 1, 1, 1, 1),
];

/** The patchiness runs between these multipliers, in cells of `patchSize` metres. */
const patchLow = 0.7;
const patchHigh = 1.3;
const patchSize = 220;
const layerPatch = 90;

/** How near a river's or a road's line a plant may stand, in metres. */
const riverClear = 10;
const roadClear = 3.5;

const peakOf = (): DressingWeights => {
	const peak = row(0, 0, 0, 0, 0, 0, 0, 0);
	for (const kind of dressingKinds)
		for (const profile of profiles)
			peak[kind] = Math.max(peak[kind], profile[kind] * patchHigh);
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
			const away = Math.sqrt(borderPoint(x, y).distanceSquared);
			const reach = smoothstep(0, apronReach, away);
			const out = row(1, 1, 1, 1, 1, 1, 1, 1);
			for (const [index, kind] of dressingKinds.entries()) {
				let planting = 0;
				for (let id = 0; id < profiles.length; id++)
					planting +=
						(biome[id] as number) * (profiles[id] as DressingWeights)[kind];
				const patch =
					patchLow +
					(patchHigh - patchLow) *
						valueNoise(seed, layerPatch + index, x / patchSize, y / patchSize);
				out[kind] = 1 + reach * (planting * patch - 1);
			}
			return out;
		},
		blocked(x, y) {
			// The baked square keeps the planting its own river and roads were drawn for.
			if (borderPoint(x, y).distanceSquared === 0) return false;
			waters ??= waterways(seed);
			return (
				riverDistanceSquared(waters, x, y) < riverClear * riverClear ||
				roadDistanceSquared(waters, x, y) < roadClear * roadClear
			);
		},
	};
}
