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
			"Concept images generated for Kinhold with the OpenAI image API (base body in an A-pose, then one garment, face or hairstyle per image), turned to 3D with Stability AI SPAR3D, rigged in Blender, animated with clips retargeted from the Quaternius Universal Animation Library (CC0), build shape keys projected from lean and heavy variants, shoulder shape keys from the chest widened with the neck and arms unscaled, hairstyles and beards fitted to every face with per-face shape keys, garments built as shells of the body, textures resized to 1024 px WebP and geometry quantized.",
		output: "assets/ford/woman-average-outfit.glb",
		sha256: "dc90cd2137eb6b98e3c6b0535ada80497ae38db5321d3f4d0f97cf2a76e01af5",
		license: "https://stability.ai/community-license-agreement",
	},
	{
		id: "man-average-outfit",
		source: "https://huggingface.co/stabilityai/stable-point-aware-3d",
		author: "Kinhold",
		edits:
			"Concept images generated for Kinhold with the OpenAI image API (base body in an A-pose, then one garment, face or hairstyle per image), turned to 3D with Stability AI SPAR3D, rigged in Blender, animated with clips retargeted from the Quaternius Universal Animation Library (CC0), build shape keys projected from lean and heavy variants, shoulder shape keys from the chest widened with the neck and arms unscaled, hairstyles and beards fitted to every face with per-face shape keys, garments built as shells of the body, textures resized to 1024 px WebP and geometry quantized.",
		output: "assets/ford/man-average-outfit.glb",
		sha256: "c6e2efd1806e313ca9db0993c06ae12730d14ac981767ae87379d9975ee52f7c",
		license: "https://stability.ai/community-license-agreement",
	},
] as const;
