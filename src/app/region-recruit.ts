import type { Dog } from "../sim/pack";
import { loyalty, recruitName } from "../sim/recruit";
import type { CompanySave, RegionSave } from "./ford-save";

/** Plain proportions: the recruit takes the look of a plain man (see docs/design/combat/recruit.md). */
const plain = { build: 0, height: 1, legs: 1, arms: 1, shoulders: 1, head: 1 };

/** A spared raider as a member of the company: its body, characteristics and morale, and its gear in its slots. */
function recruitMember(dog: Dog, hour: number): CompanySave | undefined {
	if (!dog.profile || dog.seed === undefined) return undefined;
	return {
		character: {
			name: recruitName(dog.seed),
			body: "man",
			proportions: plain,
			worn: [],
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

/** The save as it stands with the raider at `dog` moved from the pack into the roster, if it can join. */
export function withRecruit(
	save: RegionSave,
	dog: number,
): RegionSave | undefined {
	const raider = save.session?.pack?.dogs[dog];
	// Sheets keep the hour on the game clock; the leader's is the hour the save was made.
	const hour = save.company[save.selected]?.sheet?.hour ?? save.hour;
	const member = raider && recruitMember(raider, hour);
	if (!member || !save.session?.pack) return undefined;
	const dogs = save.session.pack.dogs.map((other, index) =>
		index === dog ? { ...other, state: "gone" as const, spared: false } : other,
	);
	return {
		...save,
		company: [...save.company, member],
		session: { ...save.session, pack: { ...save.session.pack, dogs } },
	};
}
