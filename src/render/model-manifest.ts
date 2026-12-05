export type ModelId = (typeof generatedModels)[number]["id"];

/**
 * Figures and props generated for Kinhold: images made for the project, turned to 3D with Stability AI SPAR3D.
 * The 3D step is covered by the Stability AI Community License, not CC0.
 */
export const generatedModels = [
	{
		id: "woman-average-outfit",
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
		source: "https://huggingface.co/stabilityai/stable-point-aware-3d",
		author: "Kinhold",
		edits:
			"Kinfall concept images turned to 3D with Stability AI SPAR3D. A Blender rebuild projects body shape keys onto the face necks, repairs the neck textures, smooths the forearms and models separate relaxed fingers. The Quaternius Universal Animation Library Standard packs supply the 60 Hz retargeted clips, including relaxed standing clips and an in-place walk and jog. Garments are body shells, and hairstyles and beards are fitted to each face with shape keys. Textures are WebP.",
		output: "assets/ford/man-average-outfit.glb",
		sha256: "2ef0608a38813af05d27bdf9ed3422935d772b0cc519485fe8cf428e050507ea",
		license: "https://stability.ai/community-license-agreement",
	},
] as const;
