import type { BodyPart } from "./field-character";
import type { Inventory } from "./inventory";

/** Points of damage each worn item takes off a blow landing on the parts it covers. */
const itemProtection: Readonly<
	Record<string, Partial<Record<BodyPart, number>>>
> = {
	helmet: { head: 6 },
	kettleHelmet: { head: 6 },
	leatherCap: { head: 3 },
	mailCoif: { head: 4 },
	ironCap: { head: 5 },
	nasalHelm: { head: 7 },
	greatHelm: { head: 9 },
	skullCrown: { head: 4 },
	hood: { head: 1 },
	gambeson: { torso: 6, belly: 6, leftArm: 3, rightArm: 3 },
	shirt: { torso: 1, belly: 1 },
	cloak: { torso: 1 },
	braies: { leftLeg: 1, rightLeg: 1 },
	boots: { leftLeg: 3, rightLeg: 3 },
	ridingBoots: { leftLeg: 4, rightLeg: 4 },
	mailHauberk: { torso: 8, belly: 7, leftArm: 4, rightArm: 4 },
	paddedTrousers: { leftLeg: 2, rightLeg: 2 },
	mailChausses: { leftLeg: 5, rightLeg: 5 },
	heavyBoots: { leftLeg: 5, rightLeg: 5 },
	gloves: { leftArm: 1, rightArm: 1 },
	shortCloak: { torso: 1 },
	furMantle: { torso: 2 },
	longTunic: { torso: 1, belly: 1 },
	paddedUndershirt: { torso: 2, belly: 2 },
	jerkin: { torso: 4, belly: 4, leftArm: 1, rightArm: 1 },
	brigandine: { torso: 9, belly: 8, leftArm: 2, rightArm: 2 },
	woolTrousers: { leftLeg: 2, rightLeg: 2 },
	leatherChausses: { leftLeg: 3, rightLeg: 3 },
	mittens: { leftArm: 1, rightArm: 1 },
	gauntlets: { leftArm: 3, rightArm: 3 },
	sandals: { leftLeg: 1, rightLeg: 1 },
};

/** The protection of the worn items of these kinds, summed per body part. */
export function protection(kinds: readonly string[]) {
	const total: Partial<Record<BodyPart, number>> = {};
	for (const kind of kinds)
		for (const [part, points] of Object.entries(itemProtection[kind] ?? {}))
			total[part as BodyPart] = (total[part as BodyPart] ?? 0) + points;
	return total;
}

/** The protection of every equipped item, summed per body part. */
export const wornProtection = (inventory: Inventory) =>
	protection(
		inventory.items.flatMap(({ kind, at }) =>
			typeof at === "string" ? [kind] : [],
		),
	);
