import type { Character } from "./character-creator";

export const proportionSliders = [
	["build", "creatorBuild", -1, 1],
	["height", "creatorHeight", 0.9, 1.1],
	["shoulders", "creatorShoulders", 0.8, 1.25],
	["legs", "creatorLegs", 0.85, 1.15],
	["arms", "creatorArms", 0.85, 1.15],
	["head", "creatorHead", 0.85, 1.15],
] as const;

// Swatch colours shown for the renderer's six skin and six hair tones.
export const appearanceTones = [
	[
		"skin",
		"creatorSkin",
		"creatorFace",
		["#f1d4bd", "#e2b89a", "#c99a78", "#a97a58", "#7f573e", "#563a2a"],
		1,
	],
	[
		"hairTone",
		"creatorHairColour",
		"creatorLooks",
		["#1d1a18", "#3b2a20", "#5a3d2a", "#8a4a26", "#c9a46a", "#a8a39c"],
		2,
	],
] as const;

export type FaceStyles = {
	heads: string[];
	hairs: string[];
	beards: string[];
};

export function randomizeAppearance(character: Character, styles: FaceStyles) {
	for (const [key, , min, max] of proportionSliders) {
		const steps = Math.round((max - min) * 100);
		const current = Math.round((character.proportions[key] - min) * 100);
		const next = differentIndex(steps + 1, current);
		character.proportions[key] = (Math.round(min * 100) + next) / 100;
	}

	character.head = otherStyle(styles.heads, character.head);
	character.hair = otherStyle(styles.hairs, character.hair);
	character.beard = otherStyle([undefined, ...styles.beards], character.beard);
	for (const [key, , , swatches, fallback] of appearanceTones)
		character[key] = differentIndex(
			swatches.length,
			character[key] ?? fallback,
		);
}

function otherStyle(
	options: readonly (string | undefined)[],
	current?: string,
) {
	return options[differentIndex(options.length, options.indexOf(current))];
}

function differentIndex(count: number, current: number) {
	if (count <= 1) return 0;
	if (!Number.isInteger(current) || current < 0 || current >= count)
		return Math.floor(Math.random() * count);
	const next = Math.floor(Math.random() * (count - 1));
	return next < current ? next : next + 1;
}
