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
			"Concept images generated for Kinhold with the OpenAI image API (base body in an A-pose, then one garment, face or hairstyle per image), turned to 3D with Stability AI SPAR3D, rigged in Blender, animated with clips retargeted from the Quaternius Universal Animation Library (CC0), build shape keys projected from lean and heavy variants, hairstyles and beards fitted to every face with per-face shape keys, garments built as shells of the body, textures resized to 1024 px WebP and geometry quantized.",
		output: "assets/ford/woman-average-outfit.glb",
		sha256: "629ed8687968baafb4f8390263bacd0923fef17461dd25960a51ce4c0044c608",
		license: "https://stability.ai/community-license-agreement",
	},
	{
		id: "man-average-outfit",
		source: "https://huggingface.co/stabilityai/stable-point-aware-3d",
		author: "Kinhold",
		edits:
			"Concept images generated for Kinhold with the OpenAI image API (base body in an A-pose, then one garment, face or hairstyle per image), turned to 3D with Stability AI SPAR3D, rigged in Blender, animated with clips retargeted from the Quaternius Universal Animation Library (CC0), build shape keys projected from lean and heavy variants, hairstyles and beards fitted to every face with per-face shape keys, garments built as shells of the body, textures resized to 1024 px WebP and geometry quantized.",
		output: "assets/ford/man-average-outfit.glb",
		sha256: "b053a5309bf069bcae7e8fc740798e0ae4ede6708d0b0ace62ea626c458c3c10",
		license: "https://stability.ai/community-license-agreement",
	},
] as const;
