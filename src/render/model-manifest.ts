export type ModelCategory = "characters" | "buildings" | "flora" | "objects";
export type StudioModel = {
	id: string;
	output: string;
	source: string;
	author: string;
	license: string;
	category?: ModelCategory;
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
			"Assembled by tools/animation/build_quaternius.py from the Quaternius Universal Base Characters and Modular Character Outfits - Fantasy Standard packs: the female base body, cut into skin panels with shared lighting normals and a recoloured linen underlayer, its head with ten faces generated with Stability AI SPAR3D, baked by tools/animation/bake_faces.py and feathered into the scalp, the peasant tunic, trousers and boots, the hairstyles rigged to the head bone, and the wool hood, capelet and cloak shaped by tools/animation/garment_cloth.py, with hem motion fitted to the running and carrying clips. The carried items, a short sword and a knife with their sheaths, a kettle helmet, a pack, rations and bandages, are modelled for Kinhold by tools/animation/figure_item_models.py and placed by tools/animation/figure_items.py: the rigid sheaths hang from the pelvis, the helmet has a solid brim, and the contoured pack fastens to the shoulders or fits over the cloak. Hand sockets hold drawn blades. The Universal Animation Library Standard packs share the skeleton, so their 60 Hz clips play as made, with no retargeting. Textures are WebP at 1024 px.",
		output: "assets/ford/woman-average-outfit.glb",
		sha256: "63a5a33a7f9d52883ddc2c94f2e416b7d823caaf7b8ac0ab18c23b0bceebf87e",
		license: "https://creativecommons.org/publicdomain/zero/1.0/",
	},
	{
		id: "man-average-outfit",
		category: "characters",
		source: "https://quaternius.com/packs/universalbasecharacters.html",
		author: "Quaternius",
		edits:
			"Assembled by tools/animation/build_quaternius.py from the Quaternius Universal Base Characters and Modular Character Outfits - Fantasy Standard packs: the male base body, cut into skin panels with shared lighting normals and a recoloured linen underlayer, its head with ten faces generated with Stability AI SPAR3D, baked by tools/animation/bake_faces.py and feathered into the scalp, the peasant tunic, trousers and boots, the hairstyles rigged to the head bone, and the wool hood, capelet and cloak shaped by tools/animation/garment_cloth.py, with hem motion fitted to the running and carrying clips. The carried items, a short sword and a knife with their sheaths, a kettle helmet, a pack, rations and bandages, are modelled for Kinhold by tools/animation/figure_item_models.py and placed by tools/animation/figure_items.py: the rigid sheaths hang from the pelvis, the helmet has a solid brim, and the contoured pack fastens to the shoulders or fits over the cloak. Hand sockets hold drawn blades. The Universal Animation Library Standard packs share the skeleton, so their 60 Hz clips play as made, with no retargeting. Textures are WebP at 1024 px.",
		output: "assets/ford/man-average-outfit.glb",
		sha256: "4e45dfff11bcd369f7de8e587ca4b8de5227e5e49e302d55eacd70607d4b6b79",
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

export const studioModels = [
	...generatedModels,
	...floraModels,
] satisfies readonly StudioModel[];
