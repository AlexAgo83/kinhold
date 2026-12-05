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
		mind: "calm" as const,
		mindReason: "millRest" as const,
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

export function useSupply(profile: FieldProfile, use: SupplyUse, hour: number) {
	switch (use) {
		case "eat":
			profile.needs.hunger = Math.min(
				maximumCondition,
				profile.needs.hunger + 30,
			);
			return true;
		case "drink":
			profile.needs.fatigue = Math.max(0, profile.needs.fatigue - 15);
			return true;
		case "treat":
			if (!woundDays(profile, hour)) return false;
			profile.wound.healsAt = Math.max(
				hour,
				profile.wound.healsAt - HOURS_PER_DAY,
			);
			return true;
	}
}
