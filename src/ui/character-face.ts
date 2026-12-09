import type { PlainMessage } from "./catalogs/format-message";

/**
 * The creator's face settings, each from -1 to 1 with 0 the face as modelled, with the labels of the
 * slider and of its two ends. The renderer reads the same keys (src/render/face-shape.ts).
 */
export const faceSliders = [
	["shape", "creatorFaceShape", "creatorFaceRound", "creatorFaceOval"],
	["nose", "creatorNose", "creatorSmaller", "creatorLarger"],
	["chin", "creatorChin", "creatorShorter", "creatorLonger"],
	["jaw", "creatorJaw", "creatorNarrower", "creatorWider"],
	["eyes", "creatorEyeSpacing", "creatorCloser", "creatorFurther"],
	["mouth", "creatorMouth", "creatorLower", "creatorHigher"],
	["forehead", "creatorForehead", "creatorLower", "creatorHigher"],
] as const satisfies readonly (readonly [
	string,
	PlainMessage,
	PlainMessage,
	PlainMessage,
])[];
export type FaceSettings = Partial<
	Record<(typeof faceSliders)[number][0], number>
>;

/**
 * Keeps the known settings, clamped to -1..1 and rounded to the slider step; drops anything else.
 * Saves and stored characters come from the player's storage, so their values are not trusted.
 */
export function faceSettings(value: unknown): FaceSettings {
	const face: FaceSettings = {};
	const stored = (value && typeof value === "object" ? value : {}) as Record<
		string,
		unknown
	>;
	for (const [key] of faceSliders) {
		const setting = stored[key];
		const clamped =
			typeof setting === "number" && Number.isFinite(setting)
				? Math.round(Math.max(-1, Math.min(1, setting)) * 100) / 100
				: 0;
		if (clamped) face[key] = clamped;
	}
	return face;
}
