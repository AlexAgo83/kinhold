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
		source: "https://huggingface.co/stabilityai/stable-point-aware-3d",
		author: "Kinhold",
		edits:
			"Kinfall concept images turned to 3D with Stability AI SPAR3D. A Blender rebuild projects body shape keys onto the face necks, repairs the neck textures, smooths the forearms and models separate relaxed fingers. The Quaternius Universal Animation Library Standard packs supply the 60 Hz retargeted clips, including relaxed standing clips and an in-place walk and jog. Garments are body shells, and hairstyles and beards are fitted to each face with shape keys. Textures are WebP.",
		output: "assets/ford/woman-average-outfit.glb",
		sha256: "9d4e4b578f7e07f6c61e56458e242be934757d1d53638bfb5228a01dc7e567b9",
		license: "https://stability.ai/community-license-agreement",
	},
	{
		id: "man-average-outfit",
		category: "characters",
		source: "https://huggingface.co/stabilityai/stable-point-aware-3d",
		author: "Kinhold",
		edits:
			"Kinfall concept images turned to 3D with Stability AI SPAR3D. A Blender rebuild projects body shape keys onto the face necks, repairs the neck textures, smooths the forearms and models separate relaxed fingers. The Quaternius Universal Animation Library Standard packs supply the 60 Hz retargeted clips, including relaxed standing clips and an in-place walk and jog. Garments are body shells, and hairstyles and beards are fitted to each face with shape keys. Textures are WebP.",
		output: "assets/ford/man-average-outfit.glb",
		sha256: "f556666649ce6857d1369d51dd73ab2b9991b29115e6813d504068779057b2a5",
		license: "https://stability.ai/community-license-agreement",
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
