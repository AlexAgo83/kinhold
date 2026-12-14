import type { DressingKind, SpeciesKind } from "../sim/world/dressing";

/** What each plant counts as for the dressing of generated ground. */
const kinds: Record<string, DressingKind> = {
	grass_medium_02: "grass",
	grass_medium_01: "grass",
	grass_bermuda_01: "grass",
	dandelion_01: "flower",
	celandine_01: "flower",
	nettle_plant: "weed",
	weed_plant_02: "weed",
	fern_02: "fern",
	shrub_03: "shrub",
	shrub_04: "shrub",
	shrub_02: "shrub",
	rock_07: "rock",
	stone_01: "rock",
	rock_moss_set_01: "rock",
	rock_moss_set_02: "rock",
	boulder_01: "rock",
	tree_stump_01: "wood",
	dead_tree_trunk: "wood",
	island_tree_01: "tree",
	island_tree_02: "tree",
	tree_small_02: "tree",
	pine_01: "pine",
	pine_02: "pine",
	pine_03: "pine",
	thorn_01: "thorn",
	thorn_02: "thorn",
	acacia_01: "acacia",
	glasswort_01: "glasswort",
	glasswort_02: "glasswort",
	willow_01: "willow",
	willow_02: "willow",
	thistle_01: "thistle",
	thistle_02: "thistle",
	reed_01: "reed",
	reed_02: "reed",
	birch_01: "birch",
	birch_02: "birch",
	juniper_01: "juniper",
	juniper_02: "juniper",
	statice_01: "statice",
	statice_02: "statice",
	yucca_01: "yucca",
	gorse_01: "gorse",
	cottongrass_01: "cottongrass",
	lichen_01: "lichen",
	marram_01: "marram",
	iris_01: "iris",
	heather_01: "heather",
	poppy_01: "poppy",
	cornflower_01: "cornflower",
	log_01: "log",
	stump_01: "stump",
	stones_01: "stones",
	mushroom_01: "mushroom",
};

/** The kinds that belong to one biome only (the renderer may import only the simulation's types). */
const species: Record<SpeciesKind, true> = {
	pine: true,
	thorn: true,
	acacia: true,
	glasswort: true,
	willow: true,
	thistle: true,
	reed: true,
	birch: true,
	juniper: true,
	statice: true,
	yucca: true,
	gorse: true,
	cottongrass: true,
	lichen: true,
	marram: true,
	iris: true,
	heather: true,
	poppy: true,
	cornflower: true,
	log: true,
	stump: true,
	stones: true,
	mushroom: true,
};

/** Whether a kind is one biome's own species, absent wherever no dressing is given. */
export const isSpecies = (kind: DressingKind): kind is SpeciesKind =>
	kind in species;

/** The dressing kind of a plant model. */
export const plantKind = (id: string): DressingKind => kinds[id] ?? "grass";

/**
 * How the plant scatter follows the dressing weight of a kind (see the simulation's dressing): the
 * usual candidates of a chunk are kept with the weight when it is below 1, and extra candidates are
 * drawn and kept in proportion to the excess when it is above 1. At weight 1, the baked square, there
 * are no extra candidates and every usual one is kept: the scatter is the one it always was.
 */
export function extraCandidates(
	perChunk: number,
	weight: number,
	peak: number,
	roll: number,
): number {
	if (weight <= 1 || peak <= 1) return 0;
	const wanted = perChunk * (peak - 1);
	return Math.floor(wanted) + (roll < wanted % 1 ? 1 : 0);
}

/** The chance that candidate `index` of a chunk with `usual` usual candidates is kept before the plant's own test. */
export function keepChance(
	index: number,
	usual: number,
	weight: number,
	peak: number,
): number {
	return index < usual ? Math.min(weight, 1) : (weight - 1) / (peak - 1);
}
