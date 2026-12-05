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
			"Concept images generated for Kinhold with the OpenAI image API (base body in an A-pose, then one garment, face or hairstyle per image), turned to 3D with Stability AI SPAR3D, rigged in Blender, animated with clips retargeted from the Quaternius Universal Animation Library (CC0), the 15 degree forward lean that retargeting left in the standing clips (Idle, FoldArms, Talk, HoldLantern, Drink) brought back to 3 degrees and in Walk to 6 degrees by rotating the chest keys, build shape keys projected from lean and heavy variants, shoulder shape keys from the chest widened with the neck and arms unscaled, hairstyles and beards fitted to every face with per-face shape keys, garments built as shells of the body, textures resized to 1024 px WebP and geometry quantized.",
		output: "assets/ford/woman-average-outfit.glb",
		sha256: "e746a4f2e6c8ee5cdc09be0e7539ad9306b4801d37ae9ed368957d37fcf594bf",
		license: "https://stability.ai/community-license-agreement",
	},
	{
		id: "man-average-outfit",
		source: "https://huggingface.co/stabilityai/stable-point-aware-3d",
		author: "Kinhold",
		edits:
			"Concept images generated for Kinhold with the OpenAI image API (base body in an A-pose, then one garment, face or hairstyle per image), turned to 3D with Stability AI SPAR3D, rigged in Blender, animated with clips retargeted from the Quaternius Universal Animation Library (CC0), the 15 degree forward lean that retargeting left in the standing clips (Idle, FoldArms, Talk, HoldLantern, Drink) brought back to 3 degrees and in Walk to 6 degrees by rotating the chest keys, build shape keys projected from lean and heavy variants, shoulder shape keys from the chest widened with the neck and arms unscaled, hairstyles and beards fitted to every face with per-face shape keys, garments built as shells of the body, textures resized to 1024 px WebP and geometry quantized.",
		output: "assets/ford/man-average-outfit.glb",
		sha256: "25c53287c0fd72e6ba8bfc914af5f66e96328d9ac7ee746ce13fe62a91557719",
		license: "https://stability.ai/community-license-agreement",
	},
] as const;
