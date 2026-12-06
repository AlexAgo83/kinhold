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
			"Assembled by tools/animation/build_quaternius.py from the Quaternius Universal Base Characters and Modular Character Outfits - Fantasy Standard packs: the female base body, cut into the skin panels each garment encloses, its head, the peasant tunic, trousers and boots, the hairstyles rigged to the head bone, and the wool cloak and hood capelet shaped over the idle pose by tools/animation/garment_cloth.py. The Universal Animation Library Standard packs share the skeleton, so their 60 Hz clips play as made, with no retargeting. Textures are WebP at 1024 px.",
		output: "assets/ford/woman-average-outfit.glb",
		sha256: "aa4586ce5c3014360bf412333467559bd3d1a32368010a2c00273bc140cd94da",
		license: "https://creativecommons.org/publicdomain/zero/1.0/",
	},
	{
		id: "man-average-outfit",
		category: "characters",
		source: "https://quaternius.com/packs/universalbasecharacters.html",
		author: "Quaternius",
		edits:
			"Assembled by tools/animation/build_quaternius.py from the Quaternius Universal Base Characters and Modular Character Outfits - Fantasy Standard packs: the male base body, cut into the skin panels each garment encloses, its head, the peasant tunic, trousers and boots, the hairstyles rigged to the head bone, and the wool cloak and hood capelet shaped over the idle pose by tools/animation/garment_cloth.py. The Universal Animation Library Standard packs share the skeleton, so their 60 Hz clips play as made, with no retargeting. Textures are WebP at 1024 px.",
		output: "assets/ford/man-average-outfit.glb",
		sha256: "1e5f297d3688d6df87b6656e6df02acbc7d8ec48f25cbacd738772e6607f6951",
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
