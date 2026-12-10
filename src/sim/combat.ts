import {
	type BodyPart,
	type FieldProfile,
	isDead,
	maximumCondition,
	needsPace,
} from "./field-character";
import { HOURS_PER_DAY } from "./game-clock";

export type Weapon = "fists" | "knife" | "sword" | "bite";
/** Attack goes for a hostile, hold fights only what is in reach with a better parry, flee runs. */
export type Stance = "attack" | "hold" | "flee";

/**
 * Seconds between two strikes, the damage of one, and whether it cuts (and so bleeds). Quick blows: each
 * damage was scaled with its interval when the rhythm was raised, so the damage a second stayed close.
 */
const weapons: Record<
	Weapon,
	{ interval: number; damage: number; cuts: boolean }
> = {
	fists: { interval: 0.8, damage: 3.4, cuts: false },
	knife: { interval: 1.0, damage: 8.75, cuts: true },
	sword: { interval: 1.4, damage: 14, cuts: true },
	bite: { interval: 0.8, damage: 7.5, cuts: true },
};
const cuts = (weapon: Weapon) => weapons[weapon].cuts;

/** The parry a stance of holding adds, as a probability taken off the attacker's chance. */
const holdParry = 0.15;
/** Falls: under a quarter of the whole body left, or this much lost in a single exchange. */
export const downFraction = 0.25;
const downLoss = 30;

const clamp = (value: number, low: number, high: number) =>
	Math.min(high, Math.max(low, value));

/** Chance that a strike lands: 50 % plus 4 points per level of Mêlée over the defender's Parade, 10 % to 90 %. */
export const hitChance = (melee: number, parry: number, holding = false) =>
	clamp(0.5 + 0.04 * (melee - parry) - (holding ? holdParry : 0), 0.1, 0.9);

/** Seconds between two strikes: slower when hunger or exhaustion slow the walk too. */
export const strikeInterval = (weapon: Weapon, pace = 1) =>
	weapons[weapon].interval / pace;

/** Seconds past a due strike a fighter still counts as fighting: longer, and it found nothing in reach. */
const strikeGrace = 0.25;

/**
 * How far a fighter is through the wait for its next strike, 0 right after one and 1 when the next is due,
 * from the fight clock and the time that strike is due; none when it is not fighting (no strike yet, or
 * its due strike found nothing in reach).
 */
export function strikeProgress(clock: number, next: number, interval: number) {
	if (next <= 0 || clock > next + strikeGrace) return undefined;
	return clamp(1 - (next - clock) / interval, 0, 1);
}

/** Pace lost to the needs, as walking already is. */
export const fightPace = (profile: FieldProfile) => needsPace(profile);

/** Damage of one strike, scaled by strength as work is (level 10 is ordinary). */
export const strikeDamage = (weapon: Weapon, strength: number) =>
	Math.round((weapons[weapon].damage * strength) / 10);

/** The part a strike lands on, from a random draw in [0, 1): limbs first, a bite favouring the legs. */
export function drawPart(draw: number, weapon: Weapon, side: number): BodyPart {
	const bite = weapon === "bite";
	const legs = bite ? 0.5 : 0.3;
	const arms = bite ? 0.15 : 0.3;
	const torso = bite ? 0.15 : 0.2;
	const left = side < 0.5;
	if (draw < legs) return left ? "leftLeg" : "rightLeg";
	if (draw < legs + arms) return left ? "leftArm" : "rightArm";
	if (draw < legs + arms + torso) return "torso";
	return draw < legs + arms + torso + 0.1 ? "belly" : "head";
}

export type Hit = {
	part: BodyPart;
	/** Points taken off the part, never more than it had. */
	lost: number;
	bleeding: boolean;
	dead: boolean;
};

/**
 * Lays one strike on a character: the part loses health, a wound opens on it (bleeding when the weapon
 * cuts, healing in about a day per ten points), and the character is dead if a vital part is gone.
 */
export function wound(
	profile: FieldProfile,
	part: BodyPart,
	damage: number,
	cutting: boolean,
	hour: number,
): Hit {
	const lost = Math.min(damage, Math.max(0, profile.health[part]));
	profile.health[part] -= lost;
	profile.wounds.push({
		part,
		healsAt: hour + (damage / 10) * HOURS_PER_DAY,
		strengthFactor: part === "leftArm" || part === "rightArm" ? 0.5 : 1,
		bleeding: cutting,
	});
	return { part, lost, bleeding: cutting, dead: isDead(profile) };
}

/** Lets `hours` of game time bleed every open cut: one point an hour on its part. */
export function bleed(profile: FieldProfile, hours: number) {
	if (!(hours > 0)) return;
	for (const { part, bleeding } of profile.wounds)
		if (bleeding)
			profile.health[part] = Math.max(0, profile.health[part] - hours);
}

/** What is left of the whole body, as a fraction. */
export const wholeness = (profile: FieldProfile) =>
	Object.values(profile.health).reduce((sum, value) => sum + value, 0) /
	(Object.keys(profile.health).length * maximumCondition);

/** A character falls down when a quarter of the body is left, or when one exchange cost 30 points or more. */
export const isDown = (profile: FieldProfile, lostInExchange = 0) =>
	wholeness(profile) < downFraction || lostInExchange >= downLoss;

/** A part at zero is out of use: an arm drops what it holds, a leg makes the character crawl. */
export const partOut = (profile: FieldProfile, part: BodyPart) =>
	profile.health[part] <= 0;

/** Moves morale by `points`, kept between 0 and 100: a hit costs some, a fallen friend more, a beaten foe gives some back. */
export function shake(profile: FieldProfile, points: number) {
	profile.needs.morale = clamp(
		profile.needs.morale + points,
		0,
		maximumCondition,
	);
}

/** Whether a fallen character can get up: the bleeding has stopped and the body is above the falling line. */
export const canRise = (profile: FieldProfile) =>
	!profile.wounds.some(({ bleeding }) => bleeding) &&
	wholeness(profile) >= downFraction;
