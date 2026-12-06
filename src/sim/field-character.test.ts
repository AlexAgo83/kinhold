import { expect, test } from "vitest";
import {
	effectiveStrength,
	healthBand,
	isNight,
	needState,
	partHealth,
	passNeeds,
	startingProfile,
	useSupply,
	woundDays,
} from "./field-character";

test("reads the starting needs and health bands from the character profile", () => {
	const profile = startingProfile(10, "thistlewake", "scout");
	expect(needState("hunger", profile.needs.hunger)).toBe("sated");
	expect(needState("fatigue", profile.needs.fatigue)).toBe("rested");
	expect(needState("morale", profile.needs.morale)).toBe("confident");
	expect([39, 40, 79, 80].map(healthBand)).toEqual([
		"critical",
		"hurt",
		"hurt",
		"healthy",
	]);
});

test("a wound reduces strength only in the injured arm and heals in game time", () => {
	const profile = startingProfile(10, "thistlewake", "scout");
	expect(woundDays(profile, 10)).toBe(2);
	expect(effectiveStrength(profile, "leftArm", 10)).toBe(5);
	expect(effectiveStrength(profile, "rightArm", 10)).toBe(10);
	expect(partHealth(profile, "leftArm", 57.99)).toBe(34);
	expect(partHealth(profile, "leftArm", 58)).toBe(100);
	expect(effectiveStrength(profile, "leftArm", 58)).toBe(10);
	expect(useSupply(profile, "treat", 10)).toBe(true);
	expect(woundDays(profile, 10)).toBe(1);
	expect(useSupply(profile, "treat", 34)).toBe(false);
});

test("needs worsen with game time and morale follows them", () => {
	const profile = startingProfile(10, "thistlewake", "scout");
	passNeeds(profile, 0);
	passNeeds(profile, -5);
	expect(profile.needs).toEqual({ hunger: 72, fatigue: 30, morale: 64 });
	passNeeds(profile, 10);
	expect(profile.needs.hunger).toBe(62);
	expect(profile.needs.fatigue).toBe(45);
	expect(profile.needs.morale).toBe(67);
	// Three days untended: starving, exhausted and in despair, never below zero.
	passNeeds(profile, 72);
	expect(profile.needs).toEqual({ hunger: 0, fatigue: 100, morale: 0 });
});

test("rest clears fatigue and a night awake tires twice as fast", () => {
	const profile = startingProfile(10, "thistlewake", "scout");
	passNeeds(profile, 2, { resting: true });
	expect(profile.needs.fatigue).toBe(6);
	expect(profile.needs.hunger).toBe(70);
	passNeeds(profile, 1, { resting: true });
	expect(profile.needs.fatigue).toBe(0);
	passNeeds(profile, 2, { night: true });
	expect(profile.needs.fatigue).toBe(6);
	expect([5, 6, 21, 22].map(isNight)).toEqual([true, false, false, true]);
});
