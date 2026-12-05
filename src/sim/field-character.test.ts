import { expect, test } from "vitest";
import {
	effectiveStrength,
	healthBand,
	needState,
	partHealth,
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
