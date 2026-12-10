import {
	type Origin,
	startingCharacteristics,
	type Trade,
} from "./characteristics";
import type { RestPose } from "./field-orders";
import { HOURS_PER_DAY } from "./game-clock";
import type { SupplyUse } from "./inventory";

export const bodyParts = [
	"head",
	"torso",
	"belly",
	"leftArm",
	"rightArm",
	"leftLeg",
	"rightLeg",
] as const;
export type BodyPart = (typeof bodyParts)[number];

/** One injury: the part it is on, when it heals, how much it weakens the part, and whether it bleeds. */
export type Wound = {
	part: BodyPart;
	healsAt: number;
	strengthFactor: number;
	bleeding: boolean;
};
export const maximumCondition = 100;
export const needs = ["hunger", "fatigue", "morale"] as const;

export function startingProfile(hour: number, origin: Origin, trade: Trade) {
	const wounds: Wound[] = [
		{
			part: "leftArm",
			healsAt: hour + 2 * HOURS_PER_DAY,
			strengthFactor: 0.5,
			bleeding: false,
		},
	];
	return {
		age: 27,
		origin,
		trade,
		health: {
			head: 100,
			torso: 92,
			belly: 100,
			leftArm: 34,
			rightArm: 100,
			leftLeg: 70,
			rightLeg: 100,
		},
		wounds,
		needs: { hunger: 72, fatigue: 30, morale: 64 },
		stats: startingCharacteristics(origin, trade),
	};
}
export type FieldProfile = ReturnType<typeof startingProfile>;

export function healthBand(health: number) {
	return health >= 80 ? "healthy" : health >= 40 ? "hurt" : "critical";
}

/** The wounds still open at an hour: bleeding, or not yet healed. */
const activeWounds = (profile: FieldProfile, hour: number) =>
	profile.wounds.filter(({ bleeding, healsAt }) => bleeding || healsAt > hour);

const daysLeft = (wound: Wound, hour: number) =>
	Math.max(0, Math.ceil((wound.healsAt - hour) / HOURS_PER_DAY));

/** Days left on the slowest open wound, or 0. */
export function woundDays(profile: FieldProfile, hour: number) {
	return Math.max(
		0,
		...activeWounds(profile, hour).map((w) => daysLeft(w, hour)),
	);
}

/** The open wound that takes longest to heal, with its days left: what the card and the sheet show. */
export function worstWound(profile: FieldProfile, hour: number) {
	const [wound] = activeWounds(profile, hour).sort(
		(a, b) => b.healsAt - a.healsAt,
	);
	return wound && { part: wound.part, days: daysLeft(wound, hour) };
}

/** A part whose wounds have all healed is whole again; otherwise it keeps what it lost. */
export function partHealth(
	profile: FieldProfile,
	part: BodyPart,
	hour: number,
) {
	const wounds = profile.wounds.filter((wound) => wound.part === part);
	return wounds.length && !wounds.some((w) => w.bleeding || w.healsAt > hour)
		? maximumCondition
		: profile.health[part];
}

export function effectiveStrength(
	profile: FieldProfile,
	part: BodyPart,
	hour: number,
) {
	const factors = activeWounds(profile, hour)
		.filter((wound) => wound.part === part)
		.map((wound) => wound.strengthFactor);
	return profile.stats.strength.level * Math.min(1, ...factors);
}

export function needState(need: (typeof needs)[number], value: number) {
	switch (need) {
		case "hunger":
			return value >= 60 ? "sated" : "hungry";
		case "fatigue":
			return value <= 40 ? "rested" : "tired";
		case "morale":
			return value >= 60 ? "confident" : "uneasy";
	}
}

// Untended, a sated stomach empties in about three days and a character tires out within a day and a half.
const hungerPerHour = 1;
const fatiguePerHour = 1.5;
// Staying up at night tires twice as fast; sitting clears full fatigue in about eight hours, lying in about five.
const nightFatiguePerHour = 3;
const restPerHour = { sit: 12, lie: 20 } as const;
// Once the stomach is empty the belly gives out in about a day.
const starvePerHour = 4;
/** Night runs from 22:00 to 06:00. */
export const isNight = (hourOfDay: number) => hourOfDay < 6 || hourOfDay >= 22;
const moralePerHour = 2;
const clampNeed = (value: number) =>
	Math.min(maximumCondition, Math.max(0, value));

/**
 * Lets `hours` of game time pass on the needs: hunger worsens, fatigue rises awake (faster at night)
 * and falls at rest, and morale drifts toward what they allow.
 */
export function passNeeds(
	profile: FieldProfile,
	hours: number,
	{ rest, night = false }: { rest?: RestPose; night?: boolean } = {},
) {
	if (!(hours > 0)) return;
	const { needs: state } = profile;
	const starving = Math.max(0, hours - state.hunger / hungerPerHour);
	state.hunger = clampNeed(state.hunger - hours * hungerPerHour);
	profile.health.belly = Math.max(
		0,
		profile.health.belly - starving * starvePerHour,
	);
	state.fatigue = clampNeed(
		state.fatigue +
			hours *
				(rest
					? -restPerHour[rest]
					: night
						? nightFatiguePerHour
						: fatiguePerHour),
	);
	// Fed and rested, morale settles near 70; starving and exhausted, it sinks toward 0.
	const target = clampNeed(
		70 -
			Math.max(0, 60 - state.hunger) * 0.6 -
			Math.max(0, state.fatigue - 40) * 0.6,
	);
	const step = hours * moralePerHour;
	state.morale = clampNeed(
		state.morale + Math.max(-step, Math.min(step, target - state.morale)),
	);
}

/** The mood morale shows: calm, shaken once hunger or exhaustion wear it below 40, breaking below 15. */
export const mindState = (morale: number) =>
	morale >= 40 ? "calm" : morale >= 15 ? "shaken" : "breaking";

/** A character dies when the head, the torso or the belly has nothing left. */
export const isDead = ({ health }: FieldProfile) =>
	health.head <= 0 || health.torso <= 0 || health.belly <= 0;

/** Pace lost to the needs: weak from hunger, then slowed by exhaustion. */
export const needsPace = ({ needs: state }: FieldProfile) =>
	(state.hunger < 15 ? 0.8 : 1) * (state.fatigue > 85 ? 0.7 : 1);

/** Tires a character by the effort of a finished walk: running costs three times as much. */
export function exert(profile: FieldProfile, effort: number, running: boolean) {
	profile.needs.fatigue = clampNeed(
		profile.needs.fatigue + effort * (running ? 1.5 : 0.5),
	);
}

export function useSupply(
	profile: FieldProfile,
	use: SupplyUse,
	hour: number,
	/** Hunger restored by food, or hours of healing taken off a wound. */
	amount = use === "eat" ? 30 : HOURS_PER_DAY,
) {
	switch (use) {
		case "eat":
			profile.needs.hunger = Math.min(
				maximumCondition,
				profile.needs.hunger + amount,
			);
			return true;
		case "treat": {
			// A bandage first stops the bleeding; otherwise it shortens the slowest wound.
			const bleeding = profile.wounds.find((wound) => wound.bleeding);
			if (bleeding) {
				bleeding.bleeding = false;
				return true;
			}
			const [slowest] = activeWounds(profile, hour).sort(
				(a, b) => b.healsAt - a.healsAt,
			);
			if (!slowest) return false;
			slowest.healsAt = Math.max(hour, slowest.healsAt - amount);
			return true;
		}
	}
}
