import { downFraction, type Weapon, wholeness } from "./combat";
import { type BodyPart, type FieldProfile, isDead } from "./field-character";
import type { MapPoint } from "./point";

/** Under this health a limb is badly hurt: an arm strikes weaker, a leg walks slower. */
const weakLimb = 40;
/** The weapon is held in the right hand (`weaponOf` takes the right hand first). */
const weaponArm: BodyPart = "rightArm";
/** Strike force left to a badly hurt weapon arm. */
const weakForce = 0.6;
/** Walking pace left on a badly hurt leg. */
const weakPace = 0.6;
/** Points a single blow on the weapon arm must cost to make the hand let go. */
const dropBlow = 8;

/** The arms and legs under `weakLimb`, which strike weaker or walk slower: the float bars mark them. */
export const weakLimbs = ({ health }: FieldProfile) =>
	(["leftArm", "rightArm", "leftLeg", "rightLeg"] as const).filter(
		(part) => health[part] < weakLimb,
	);

/** The share of a fighter's strike force the weapon arm still gives. */
export const armForce = (profile: FieldProfile) =>
	profile.health[weaponArm] < weakLimb ? weakForce : 1;

/** A bad blow on the weapon arm, leaving it badly hurt, makes the hand drop a blade. */
export const dropsWeapon = (
	profile: FieldProfile,
	weapon: Weapon,
	part: BodyPart,
	lost: number,
) =>
	(weapon === "knife" || weapon === "sword") &&
	part === weaponArm &&
	lost >= dropBlow &&
	profile.health[weaponArm] < weakLimb;

/** The share of the walking pace the legs still give: the worse leg counts. */
export const legPace = ({ health }: FieldProfile) =>
	Math.min(health.leftLeg, health.rightLeg) < weakLimb ? weakPace : 1;

/** A leg at zero is broken: its owner goes down and cannot be helped up until it heals. */
export const legBroken = ({ health }: FieldProfile) =>
	health.leftLeg <= 0 || health.rightLeg <= 0;

/** Seconds an ally takes to help a fallen member up, and how near they must stand. */
export const helpTime = 3;
const helpReach = 1.6;

/** A fallen member who can be helped up: alive, a quarter of the body left, both legs whole. */
export const canBeHelped = (profile: FieldProfile) =>
	!isDead(profile) && wholeness(profile) >= downFraction && !legBroken(profile);

export type Helper = MapPoint & {
	profile: FieldProfile;
	down: boolean;
	/** Fight clock of the last blow they took. */
	hitAt?: number;
};
/** An ally lifting a fallen member: who, and since when on the fight clock. */
export type Help = { helper: number; since: number };

/**
 * Advances every helping-up at `clock`: the nearest standing ally within reach of a fallen member who can be
 * helped starts lifting them; a blow on the helper, the helper falling or stepping away stops it; after
 * `helpTime` the fallen member is up. Returns who was lifted this step and by whom, and keeps `helps` current.
 */
export function stepHelp(
	helps: Map<number, Help>,
	members: readonly Helper[],
	clock: number,
) {
	const lifted: { member: number; helper: number }[] = [];
	const near = (a: MapPoint, b: MapPoint) =>
		Math.hypot(a.x - b.x, a.y - b.y) <= helpReach;
	const busy = new Set([...helps.values()].map(({ helper }) => helper));
	members.forEach((fallen, index) => {
		const help = helps.get(index);
		if (!fallen.down || !canBeHelped(fallen.profile)) {
			helps.delete(index);
			return;
		}
		if (help) {
			const helper = members[help.helper];
			const stopped =
				!helper ||
				helper.down ||
				!near(helper, fallen) ||
				(helper.hitAt ?? Number.NEGATIVE_INFINITY) >= help.since;
			if (stopped) {
				helps.delete(index);
				busy.delete(help.helper);
			} else if (clock - help.since >= helpTime) {
				helps.delete(index);
				busy.delete(help.helper);
				lifted.push({ member: index, helper: help.helper });
			}
			return;
		}
		let best: number | undefined;
		members.forEach((ally, other) => {
			if (
				other === index ||
				ally.down ||
				busy.has(other) ||
				!near(ally, fallen)
			)
				return;
			const far = (at: number) =>
				Math.hypot(
					(members[at] as Helper).x - fallen.x,
					(members[at] as Helper).y - fallen.y,
				);
			if (best === undefined || far(other) < far(best)) best = other;
		});
		if (best === undefined) return;
		// The step that starts it counts as its first moment: a blow landing this same step stops it.
		helps.set(index, { helper: best, since: clock });
		busy.add(best);
	});
	return lifted;
}
