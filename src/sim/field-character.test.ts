import { expect, test } from "vitest";
import {
	effectiveStrength,
	healthBand,
	isDead,
	isNight,
	needState,
	needsPace,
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
	passNeeds(profile, 2, { rest: "sit" });
	expect(profile.needs.fatigue).toBe(6);
	expect(profile.needs.hunger).toBe(70);
	passNeeds(profile, 1, { rest: "sit" });
	expect(profile.needs.fatigue).toBe(0);
	passNeeds(profile, 2, { night: true });
	expect(profile.needs.fatigue).toBe(6);
	expect([5, 6, 21, 22].map(isNight)).toEqual([true, false, false, true]);
	// Lying down recovers faster than sitting: an hour lying clears what an hour and two thirds sitting does.
	const lying = startingProfile(10, "thistlewake", "scout");
	const sitting = startingProfile(10, "thistlewake", "scout");
	passNeeds(lying, 1, { rest: "lie" });
	passNeeds(sitting, 1, { rest: "sit" });
	expect(lying.needs.fatigue).toBe(10);
	expect(sitting.needs.fatigue).toBe(18);
});

test("an empty stomach wears the belly down until the character dies, and low needs slow it", () => {
	const profile = startingProfile(10, "thistlewake", "scout");
	expect(needsPace(profile)).toBe(1);
	// 72 hours to empty the stomach, then 4 belly health an hour.
	passNeeds(profile, 74);
	expect(profile.needs.hunger).toBe(0);
	expect(profile.health.belly).toBe(92);
	expect(isDead(profile)).toBe(false);
	expect(needsPace(profile)).toBeCloseTo(0.56);
	passNeeds(profile, 23);
	expect(profile.health.belly).toBe(0);
	expect(isDead(profile)).toBe(true);
});

test("berries take less of the edge off hunger than rations", () => {
	const profile = startingProfile(10, "thistlewake", "scout");
	profile.needs.hunger = 50;
	useSupply(profile, "eat", 0, 8);
	expect(profile.needs.hunger).toBe(58);
	useSupply(profile, "eat", 0);
	expect(profile.needs.hunger).toBe(88);
});

test("rest restores morale twice as fast", () => {
	const resting = startingProfile(10, "thistlewake", "scout");
	const awake = startingProfile(10, "thistlewake", "scout");
	resting.needs.morale = awake.needs.morale = 20;
	passNeeds(resting, 1, { rest: "sit" });
	passNeeds(awake, 1);
	expect(resting.needs.morale - 20).toBe(2 * (awake.needs.morale - 20));
});

test("herbs take eight hours off a wound, a third of a bandage", () => {
	const profile = startingProfile(10, "thistlewake", "scout");
	expect(useSupply(profile, "treat", 10, 8)).toBe(true);
	expect(profile.wounds[0]?.healsAt).toBe(50);
	expect(useSupply(profile, "treat", 10)).toBe(true);
	expect(profile.wounds[0]?.healsAt).toBe(26);
});
