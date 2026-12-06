import {
	type Origin,
	startingCharacteristics,
	type Trade,
} from "./characteristics";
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
type BodyPart = (typeof bodyParts)[number];
export const maximumCondition = 100;
export const needs = ["hunger", "fatigue", "morale"] as const;

export function startingProfile(hour: number, origin: Origin, trade: Trade) {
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
		wound: {
			part: "leftArm" as BodyPart,
			healsAt: hour + 2 * HOURS_PER_DAY,
			strengthFactor: 0.5,
		},
		needs: { hunger: 72, fatigue: 30, morale: 64 },
		stats: startingCharacteristics(origin, trade),
	};
}
export type FieldProfile = ReturnType<typeof startingProfile>;

export function healthBand(health: number) {
	return health >= 80 ? "healthy" : health >= 40 ? "hurt" : "critical";
}

export function woundDays(profile: FieldProfile, hour: number) {
	return Math.max(0, Math.ceil((profile.wound.healsAt - hour) / HOURS_PER_DAY));
}

export function partHealth(
	profile: FieldProfile,
	part: BodyPart,
	hour: number,
) {
	return part === profile.wound.part && !woundDays(profile, hour)
		? maximumCondition
		: profile.health[part];
}

export function effectiveStrength(
	profile: FieldProfile,
	part: BodyPart,
	hour: number,
) {
	const strength = profile.stats.strength.level;
	return part === profile.wound.part && woundDays(profile, hour)
		? strength * profile.wound.strengthFactor
		: strength;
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
// Staying up at night tires twice as fast; resting clears full fatigue in about eight hours.
const nightFatiguePerHour = 3;
const restPerHour = 12;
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
	{ resting = false, night = false } = {},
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
				(resting ? -restPerHour : night ? nightFatiguePerHour : fatiguePerHour),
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
		case "treat":
			if (!woundDays(profile, hour)) return false;
			profile.wound.healsAt = Math.max(hour, profile.wound.healsAt - amount);
			return true;
	}
}
