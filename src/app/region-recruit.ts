import type { Dog } from "../sim/pack";
import { loyalty, recruitName } from "../sim/recruit";
import type { CompanySave } from "./ford-save";

/** Plain proportions: the recruit takes the look of a plain man (see docs/design/combat/recruit.md). */
const plain = { build: 0, height: 1, legs: 1, arms: 1, shoulders: 1, head: 1 };

/**
 * A spared raider as a member of the company: its figure (drawn from its seed), characteristics and morale, its gear
 * in its slots, and a low loyalty.
 */
export function recruitMember(
	dog: Pick<Dog, "x" | "y" | "heading" | "profile" | "gear" | "seed">,
	hour: number,
): CompanySave | undefined {
	if (!dog.profile || dog.seed === undefined) return undefined;
	return {
		character: {
			name: recruitName(dog.seed),
			body: "man",
			proportions: plain,
			worn: [],
			seed: dog.seed,
		},
		position: { x: dog.x, y: dog.y },
		heading: dog.heading,
		sheet: {
			hour,
			profile: structuredClone(dog.profile),
			inventory: {
				width: 10,
				height: 6,
				items: (dog.gear ?? []).map(({ kind, slot }, index) => ({
					id: `recruit-${dog.seed}-${index}`,
					kind,
					at: slot,
				})),
			},
			loyalty: loyalty(undefined, dog.profile.needs.morale, 0),
		},
	};
}
