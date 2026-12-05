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
			"Assembled by tools/animation/build_quaternius.py from the Quaternius Universal Base Characters and Modular Character Outfits - Fantasy Standard packs: the female base body, cut into the skin panels each garment encloses, its head, the peasant tunic, trousers and boots, and the hairstyles rigged to the head bone. The Universal Animation Library Standard packs share the skeleton, so their 60 Hz clips play as made, with no retargeting. Textures are WebP at 1024 px.",
		output: "assets/ford/woman-average-outfit.glb",
		sha256: "0a25a4357ba3b8754540745a6e16ddea7990a9b9689f933fe4b5fe7af0f73eed",
		license: "https://creativecommons.org/publicdomain/zero/1.0/",
	},
	{
		id: "man-average-outfit",
		category: "characters",
		source: "https://quaternius.com/packs/universalbasecharacters.html",
		author: "Quaternius",
		edits:
			"Assembled by tools/animation/build_quaternius.py from the Quaternius Universal Base Characters and Modular Character Outfits - Fantasy Standard packs: the male base body, cut into the skin panels each garment encloses, its head, the peasant tunic, trousers and boots, and the hairstyles rigged to the head bone. The Universal Animation Library Standard packs share the skeleton, so their 60 Hz clips play as made, with no retargeting. Textures are WebP at 1024 px.",
		output: "assets/ford/man-average-outfit.glb",
		sha256: "0bcea3d6d22f9f4475c6be419e196f04a1638be36fa9126a6e8d2657db965176",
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
