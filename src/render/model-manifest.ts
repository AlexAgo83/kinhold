export type ModelCategory = "characters" | "buildings" | "flora" | "objects";
export type StudioModel = {
	id: string;
	output: string;
	source: string;
	author: string;
	license: string;
	category?: ModelCategory;
	/** Shown by another object's model, having none of its own. */
	fallback?: boolean;
};
export type ModelId = (typeof studioModels)[number]["id"];

/**
 * Figures and props generated for Kinhold: images made for the project, turned to 3D with Stability AI SPAR3D.
 * The 3D step is covered by the Stability AI Community License, not CC0.
 */
export const generatedModels = [
	{
		id: "woman-average-outfit",
		category: "characters",
		source: "https://quaternius.com/packs/universalbasecharacters.html",
		author: "Quaternius",
		edits:
			"Assembled by tools/animation/build_quaternius.py from the Quaternius Universal Base Characters and Modular Character Outfits - Fantasy Standard packs: the female base body, cut into skin panels with shared lighting normals and a recoloured linen underlayer, its head with ten faces generated with Stability AI SPAR3D, baked by tools/animation/bake_faces.py and feathered into the scalp, the peasant tunic, trousers and boots, laced and riding boots generated for Kinhold with InstantMesh from its own illustrations (its Zero123++ and nvdiffrast weights carry non-commercial terms) and fitted to the feet by tools/animation/figure_boots.py, the hairstyles rigged to the head bone, and the wool hood, capelet and cloak shaped by tools/animation/garment_cloth.py, with hem motion fitted to the running and carrying clips. The carried items, a short sword and a knife with their sheaths, a kettle helmet, a pack, rations and bandages, are modelled for Kinhold by tools/animation/figure_item_models.py and placed by tools/animation/figure_items.py: the rigid sheaths hang from the pelvis, the helmet has a solid brim, and the contoured pack fastens to the shoulders or fits over the cloak. Hand sockets hold drawn blades. The Universal Animation Library Standard packs share the skeleton, so their 60 Hz clips play as made, with no retargeting. Textures are WebP at 1024 px.",
		output: "assets/ford/woman-average-outfit.glb",
		sha256: "70a60dc52f2c0cab7c49c8b6333957b92f93c4fbebf4889cad9b47f1c07ee55f",
		license: "https://creativecommons.org/publicdomain/zero/1.0/",
	},
	{
		id: "man-average-outfit",
		category: "characters",
		source: "https://quaternius.com/packs/universalbasecharacters.html",
		author: "Quaternius",
		edits:
			"Assembled by tools/animation/build_quaternius.py from the Quaternius Universal Base Characters and Modular Character Outfits - Fantasy Standard packs: the male base body, cut into skin panels with shared lighting normals and a recoloured linen underlayer, its head with ten faces generated with Stability AI SPAR3D, baked by tools/animation/bake_faces.py and feathered into the scalp, the peasant tunic, trousers and boots, laced and riding boots generated for Kinhold with InstantMesh from its own illustrations (its Zero123++ and nvdiffrast weights carry non-commercial terms) and fitted to the feet by tools/animation/figure_boots.py, the hairstyles rigged to the head bone, and the wool hood, capelet and cloak shaped by tools/animation/garment_cloth.py, with hem motion fitted to the running and carrying clips. The carried items, a short sword and a knife with their sheaths, a kettle helmet, a pack, rations and bandages, are modelled for Kinhold by tools/animation/figure_item_models.py and placed by tools/animation/figure_items.py: the rigid sheaths hang from the pelvis, the helmet has a solid brim, and the contoured pack fastens to the shoulders or fits over the cloak. Hand sockets hold drawn blades. The Universal Animation Library Standard packs share the skeleton, so their 60 Hz clips play as made, with no retargeting. Textures are WebP at 1024 px.",
		output: "assets/ford/man-average-outfit.glb",
		sha256: "00f9b579ffa6d7a911997d65d59d04633f1c067e9b145a1571075a90db0f32ae",
		license: "https://creativecommons.org/publicdomain/zero/1.0/",
	},
	{
		id: "wolf",
		category: "characters",
		source: "https://quaternius.com/packs/ultimateanimatedanimals.html",
		author: "Quaternius",
		edits:
			"Used as made from the Quaternius Ultimate Animated Animals pack; the render layer tints it mangy brown for the ditchdog pack.",
		output: "assets/ford/wolf.glb",
		sha256: "e3e9cbda69e7b46a6a0ce465204f54c2d957301ae4006e16c1d9230ffc4e6931",
		license: "https://creativecommons.org/publicdomain/zero/1.0/",
	},
	{
		id: "deer",
		category: "characters",
		source: "https://poly.pizza/m/T6Cs7tmMHJ",
		author: "Quaternius",
		edits:
			"From the Quaternius Ultimate Animated Animals pack; tools/animation/prepare_animal.py keeps the clips the game plays once each and tools/animation/flatten_animal.py bakes its armature scale into metres.",
		output: "assets/ford/deer.glb",
		sha256: "5aae3040638691e574d7f96e59be2b7e19ad72ebca3ff0821903a2dc114ab411",
		license: "https://creativecommons.org/publicdomain/zero/1.0/",
	},
] as const;

const floraModels = (
	["fern_02", "nettle_plant", "shrub_02", "boulder_01", "rock_07"] as const
).map(
	(id) =>
		({
			id,
			category: "flora",
			output: `assets/ford/flora/${id}.glb`,
			source: `https://polyhaven.com/a/${id}`,
			author: "Poly Haven",
			license: "https://creativecommons.org/publicdomain/zero/1.0/",
		}) satisfies StudioModel,
);

const repository = "https://github.com/AlexAgo83/kinhold/blob/main";

/** Biome plants built for Kinhold by tools/animation/flora_species.py. */
const speciesModels = (
	[
		"pine_01",
		"pine_02",
		"pine_03",
		"thorn_01",
		"thorn_02",
		"acacia_01",
		"glasswort_01",
		"glasswort_02",
		"willow_01",
		"willow_02",
		"thistle_01",
		"thistle_02",
		"reed_01",
		"reed_02",
		"birch_01",
		"birch_02",
		"juniper_01",
		"juniper_02",
		"statice_01",
		"statice_02",
		"yucca_01",
		"gorse_01",
		"cottongrass_01",
		"lichen_01",
		"marram_01",
		"iris_01",
		"heather_01",
		"poppy_01",
		"cornflower_01",
		"log_01",
		"stump_01",
		"stones_01",
		"mushroom_01",
	] as const
).map(
	(id) =>
		({
			id,
			category: "flora",
			output: `assets/ford/flora/${id}.glb`,
			source: `${repository}/tools/animation/${id.startsWith("willow") || id.startsWith("thistle") ? "flora_thistlewake" : id.startsWith("reed") || id.startsWith("birch") ? "flora_wetland" : /^(juniper|statice|yucca|gorse)/.test(id) ? "flora_biomes" : /^(cottongrass|lichen|marram|iris)/.test(id) ? "flora_lot1" : /^(heather|poppy|cornflower)/.test(id) ? "flora_lot2" : /^(log|stump|stones|mushroom)/.test(id) ? "ground_details" : "flora_species"}.py`,
			author: "Kinfall contributors",
			license: `${repository}/LICENSE`,
		}) satisfies StudioModel,
);
/** How the studio draws an object: an item model from the figure file, or the region's own builder. */
export type ObjectBuild =
	| { item: string }
	| { builder: "crate" | "bag" | "chest" | "berryBush" | "herbPatch" };
const figureItem = (id: string, item: string) =>
	({
		id,
		category: "objects",
		build: { item },
		output: "assets/ford/man-average-outfit.glb",
		source: `${repository}/tools/animation/figure_item_models.py`,
		author: "Kinfall contributors",
		license: "https://creativecommons.org/publicdomain/zero/1.0/",
	}) as const;
/** A hunting spoil: modelled like the carried items, but kept in its own small file (game_items.py). */
const gameItem = (id: string, item: string) =>
	({
		...figureItem(id, item),
		output: "assets/ford/items/game-items.glb",
		source: `${repository}/tools/animation/game_items.py`,
	}) as const;
const builtObject = (
	id: string,
	builder: Extract<ObjectBuild, { builder: string }>["builder"],
	file: string,
	fallback?: true,
) =>
	({
		id,
		category: "objects",
		build: { builder },
		output: file,
		source: `${repository}/${file}`,
		author: "Kinfall contributors",
		license: `${repository}/LICENSE`,
		...(fallback && { fallback }),
	}) as const;

/** The parts of the places of the history, built by tools/animation/places_kit.py and drawn by src/render/place-models.ts. */
const placeModels = (["hut", "post", "hearth"] as const).map(
	(part) =>
		({
			id: `place-${part}`,
			category: "buildings",
			output: `assets/places/${part}.glb`,
			source: `${repository}/tools/animation/places_kit.py`,
			author: "Kinfall contributors",
			license: `${repository}/LICENSE`,
		}) satisfies StudioModel,
);

/** Everything the game lays on the ground or carries, drawn by the region's own code. */
export const objectModels = [
	figureItem("object-sword", "sword"),
	figureItem("object-knife", "knife"),
	figureItem("object-helmet", "helmet"),
	figureItem("object-pack", "pack"),
	figureItem("object-rations", "rations"),
	figureItem("object-bandages", "bandages"),
	gameItem("object-venison", "venison"),
	gameItem("object-hide", "hide"),
	gameItem("object-bone", "bone"),
	gameItem("object-round-shield", "roundShield"),
	// Meat has no model of its own: a pile of it lies as a crate, as loose garments do.
	builtObject("object-meat", "crate", "src/render/region-loot.ts", true),
	builtObject("object-cooked-meat", "crate", "src/render/region-loot.ts", true),
	builtObject("object-chest", "chest", "src/render/region-chest.ts"),
	builtObject("object-bag", "bag", "src/render/region-loot.ts"),
	builtObject("object-crate", "crate", "src/render/region-loot.ts"),
	builtObject("object-berry-bush", "berryBush", "src/render/region-bush.ts"),
	builtObject("object-herb-patch", "herbPatch", "src/render/region-bush.ts"),
] satisfies readonly (StudioModel & { build: ObjectBuild })[];

export const studioModels = [
	...generatedModels,
	...floraModels,
	...speciesModels,
	...placeModels,
	...objectModels,
] satisfies readonly StudioModel[];
