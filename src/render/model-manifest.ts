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
		sha256: "9d8fe84c44f58f08b00573a079a793369ce5d2ddc982bfd2663b1ea777216714",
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
		sha256: "2ef0608a38813af05d27bdf9ed3422935d772b0cc519485fe8cf428e050507ea",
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
