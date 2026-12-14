import { biomeWeightsAt, coarseHeightAt } from "./coarse-field";
import { seaLevel } from "./island";
import { valueNoise } from "./noise";
import {
	riverDistanceSquared,
	roadDistanceSquared,
	waterways,
} from "./polylines";
import {
	birchRise,
	birchShare,
	bogShare,
	creekShare,
	darkWeight,
	duneShare,
	floodShare,
	pineDensityOver,
	pineDensityUnder,
	pineSizeUnder,
	reedShare,
	screeShare,
	snowWeight,
} from "./sub-biome";
import { standingWater } from "./waters";
import { biomeIds } from "./world-plan";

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
	"reed",
	"birch",
	"juniper",
	"statice",
	"yucca",
	"gorse",
	"cottongrass",
	"lichen",
	"marram",
	"iris",
	"heather",
	"poppy",
	"cornflower",
	"log",
	"stump",
	"stones",
	"mushroom",
] as const;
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
	/** The size multiplier of a kind at a point: 1, except the pines, smaller under Lanternfell's snow (sub-biome.ts). */
	size(kind: DressingKind, x: number, y: number): number;
};

const lanternId = biomeIds.indexOf("lanternfell");
const saltId = biomeIds.indexOf("saltmeadow");
const thistleId = biomeIds.indexOf("thistlewake");

/** Past this distance from a river the flood meadows are zero (sub-biome.ts). */
const floodReach = 90;

/** The coarse ground at a point: its slope (rise over run over 60 m) and how far it stands over its surroundings. */
function coarseGround(seed: number, x: number, y: number, height: number) {
	const h = (dx: number, dy: number) =>
		coarseHeightAt(seed, x + dx, y + dy, biomeWeightsAt(seed, x + dx, y + dy));
	const slope = Math.hypot(h(60, 0) - height, h(0, 60) - height) / 60;
	const ring =
		(h(150, 0) +
			h(-150, 0) +
			h(0, 150) +
			h(0, -150) +
			h(105, 105) +
			h(-105, -105)) /
		6;
	return { slope, crest: height - ring };
}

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
	// Saltmeadow's reeds in its reed marsh and Thistlewake's birches in its birch copses (sub-biome.ts).
	reed: [0, 1.8, 0, 0],
	birch: [0, 0, 0, 1.4],
	// A second plant for each main biome, below its main species.
	juniper: [1.2, 0, 0, 0],
	statice: [0, 1.4, 0, 0],
	yucca: [0, 0, 0.9, 0],
	gorse: [0, 0, 0, 1.0],
	// One plant for each of the sub-biomes of M-2299: the bog, the scree, the dunes and the creeks and flood meadows.
	cottongrass: [1.6, 0, 0, 0],
	lichen: [1.8, 0, 0, 0],
	marram: [0, 1.8, 0, 0],
	iris: [0, 1.2, 0, 1.0],
	// Heather under the pines and on Thistlewake's slopes, and Thistlewake's poppies and cornflowers in drifts.
	heather: [1.0, 0, 0, 0.8],
	poppy: [0, 0, 0, 1.6],
	cornflower: [0, 0, 0, 1.4],
	// Ground details: fallen wood where trees grow, stones everywhere (most on the steps), mushrooms where it is damp.
	log: [1.2, 0, 0, 0.8],
	stump: [1.0, 0, 0, 0.9],
	stones: [0.6, 0.5, 1.6, 0.6],
	mushroom: [1.4, 0, 0, 0.9],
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
	// The dark pine hollows (sub-biome.ts) thicken the pines up to this much over their profile.
	peak.pine *= pineDensityOver(1);
	return peak;
};

/** The dressing of one world seed. */
export function createDressing(seed: number): Dressing {
	const peak = peakOf();
	// The waterways of a seed are built on first use: the planting alone does not need them.
	let waters: ReturnType<typeof waterways> | undefined;
	// The snow of the last point asked: the renderer asks `at` and then `size` at the same chunk middle.
	const last = { x: Number.NaN, y: Number.NaN, snow: 0 };
	const snowAt = (x: number, y: number, biome = biomeWeightsAt(seed, x, y)) => {
		if (x === last.x && y === last.y) return last.snow;
		const lantern = biome[lanternId] as number;
		last.x = x;
		last.y = y;
		last.snow =
			lantern > 0
				? snowWeight(seed, x, y, lantern, coarseHeightAt(seed, x, y, biome))
				: 0;
		return last.snow;
	};
	return {
		peak,
		at(x, y) {
			const biome = biomeWeightsAt(seed, x, y);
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
				out[kind] = planting * patch(index);
			}
			for (const [index, kind] of speciesKinds.entries()) {
				let planting = 0;
				for (let id = 0; id < species[kind].length; id++)
					planting += (biome[id] as number) * (species[kind][id] as number);
				out[kind] = planting * patch(dressingKinds.length + index);
			}
			// The reed marsh holds the reeds along the rivers, and the birch copses the birches in noise patches.
			if (out.reed > 0) {
				waters ??= waterways(seed);
				out.reed *= reedShare(Math.sqrt(riverDistanceSquared(waters, x, y)));
			}
			if (out.birch > 0) out.birch *= birchShare(seed, x, y, birchRise + 1.5);
			// The sub-biomes' own plants: each follows its share function, read from the coarse ground at the point, and
			// only where its biome is strong enough to matter (the ground is read lazily: a few coarse heights each).
			const lanternHere = biome[lanternId] as number;
			const saltHere = biome[saltId] as number;
			const thistleHere = biome[thistleId] as number;
			let height: number | undefined;
			const heightHere = () => (height ??= coarseHeightAt(seed, x, y, biome));
			if (lanternHere > 0.3) {
				const ground = coarseGround(seed, x, y, heightHere());
				out.cottongrass *= bogShare(ground.slope, ground.crest);
				out.lichen *= screeShare(ground.slope, ground.crest);
			} else {
				out.cottongrass = 0;
				out.lichen = 0;
			}
			if (saltHere > 0.3)
				out.marram *= duneShare(seed, x, y, heightHere() - seaLevel);
			else out.marram = 0;
			const irisPatch = patch(
				dressingKinds.length + speciesKinds.indexOf("iris"),
			);
			let iris = 0;
			if (saltHere > 0.3)
				iris +=
					saltHere *
					(species.iris[saltId] as number) *
					creekShare(seed, x, y, heightHere() - seaLevel);
			if (thistleHere > 0.3) {
				waters ??= waterways(seed);
				const river = Math.sqrt(riverDistanceSquared(waters, x, y));
				if (river < floodReach)
					iris +=
						thistleHere *
						(species.iris[thistleId] as number) *
						floodShare(river, coarseGround(seed, x, y, heightHere()).crest);
			}
			out.iris = irisPatch * iris;
			// Lanternfell's snowy ridges thin the pines.
			if (out.pine > 0) out.pine *= pineDensityUnder(snowAt(x, y, biome));
			// And its dark pine hollows, in the valleys under the snow line, thicken them.
			const lantern = biome[lanternId] as number;
			if (out.pine > 0 && lantern > 0)
				out.pine *= pineDensityOver(
					darkWeight(lantern, coarseHeightAt(seed, x, y, biome)),
				);
			return out;
		},
		blocked(x, y) {
			if (standingWater(seed, x, y)) return true;
			waters ??= waterways(seed);
			return (
				riverDistanceSquared(waters, x, y) < riverClear * riverClear ||
				roadDistanceSquared(waters, x, y) < roadClear * roadClear
			);
		},
		size(kind, x, y) {
			return kind === "pine" ? pineSizeUnder(snowAt(x, y)) : 1;
		},
		riverDistance(x, y) {
			waters ??= waterways(seed);
			return Math.sqrt(riverDistanceSquared(waters, x, y));
		},
	};
}
