// Cold nights and rain wear a member down unless dressed or by a fire. See docs/design/survival/exposure.md.
/** How much cold a night brings, and how much more rain adds, in points of warmth needed. */
const nightChill = 6;
const rainChill = 4;
/** The warmth a worn garment gives, by its family: wool keeps warm; a generated variant counts as its family. */
const garmentWarmth: readonly (readonly [string, number])[] = [
	["tunic", 3],
	["trousers", 2],
	["boots", 1],
	["shirt", 1],
	["cloak", 3],
	["hood", 1],
	["gloves", 1],
];
/** What each point of warmth short costs an hour: fatigue, and health off the torso. */
const fatiguePerPoint = 1;
const healthPerPoint = 0.3;

/** How warm the worn garments keep a member: each counts once, by the first family its name starts with. */
export const warmth = (garments: readonly string[]) =>
	garments.reduce(
		(sum, garment) =>
			sum +
			(garmentWarmth.find(([family]) => garment.startsWith(family))?.[1] ?? 0),
		0,
	);

/** How a member stands against the weather: warm, well covered, cold, or soaked through. */
export type Exposure = "warm" | "covered" | "cold" | "soaked";

/**
 * What the night and the rain do to a member wearing `garments`, by a lit fire or not: how they stand, and the
 * fatigue and torso health an hour of it costs.
 */
export function exposure({
	night,
	rain,
	garments,
	fire,
}: {
	night: boolean;
	rain: boolean;
	garments: readonly string[];
	fire: boolean;
}): { state: Exposure; fatigue: number; health: number } {
	const chill = (night ? nightChill : 0) + (rain ? rainChill : 0);
	if (fire || chill === 0) return { state: "warm", fatigue: 0, health: 0 };
	const short = Math.max(0, chill - warmth(garments));
	if (short === 0) return { state: "covered", fatigue: 0, health: 0 };
	return {
		state: rain ? "soaked" : "cold",
		fatigue: short * fatiguePerPoint,
		health: short * healthPerPoint,
	};
}
