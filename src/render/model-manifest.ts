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
			"Assembled by tools/animation/build_quaternius.py from the Quaternius Universal Base Characters and Modular Character Outfits - Fantasy Standard packs: the female base body, cut into the skin panels each garment encloses, its head with ten faces generated with Stability AI SPAR3D and baked onto its front by tools/animation/bake_faces.py, the peasant tunic, trousers and boots, the hairstyles rigged to the head bone, and the wool cloak and hood capelet shaped over the idle pose by tools/animation/garment_cloth.py. The carried items, a short sword and a knife with their sheaths, a kettle helmet, a pack, rations and bandages, are modelled for Kinhold by tools/animation/figure_items.py: the sheathed weapons hang from the pelvis, the helmet from the head and the pack from the chest or the cloak, with hand sockets for a drawn blade. The Universal Animation Library Standard packs share the skeleton, so their 60 Hz clips play as made, with no retargeting. Textures are WebP at 1024 px.",
		output: "assets/ford/woman-average-outfit.glb",
		sha256: "3d1a11d8eac9b9ecab52506a2959e782d9bba86a11f30187bb0389393f25280d",
		license: "https://creativecommons.org/publicdomain/zero/1.0/",
	},
	{
		id: "man-average-outfit",
		category: "characters",
		source: "https://quaternius.com/packs/universalbasecharacters.html",
		author: "Quaternius",
		edits:
			"Assembled by tools/animation/build_quaternius.py from the Quaternius Universal Base Characters and Modular Character Outfits - Fantasy Standard packs: the male base body, cut into the skin panels each garment encloses, its head with ten faces generated with Stability AI SPAR3D and baked onto its front by tools/animation/bake_faces.py, the peasant tunic, trousers and boots, the hairstyles rigged to the head bone, and the wool cloak and hood capelet shaped over the idle pose by tools/animation/garment_cloth.py. The carried items, a short sword and a knife with their sheaths, a kettle helmet, a pack, rations and bandages, are modelled for Kinhold by tools/animation/figure_items.py: the sheathed weapons hang from the pelvis, the helmet from the head and the pack from the chest or the cloak, with hand sockets for a drawn blade. The Universal Animation Library Standard packs share the skeleton, so their 60 Hz clips play as made, with no retargeting. Textures are WebP at 1024 px.",
		output: "assets/ford/man-average-outfit.glb",
		sha256: "59e8a3355fde9e36be3286a67e52320ac18ea0a7c96765f060ac7ac625a9a353",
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
