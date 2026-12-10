import { expect, test } from "vitest";
import {
	bleed,
	canRise,
	drawPart,
	hitChance,
	isDown,
	partOut,
	shake,
	strikeDamage,
	strikeInterval,
	strikeProgress,
	wound,
} from "./combat";
import { startingProfile } from "./field-character";
import { seededRandom } from "./random";

const fresh = () => startingProfile(10, "thistlewake", "scout");

test("a seeded stream repeats from the same seed and differs from another", () => {
	const draw = (seed: number) => {
		const next = seededRandom(seed);
		return [next(), next(), next()];
	};
	expect(draw(7)).toEqual(draw(7));
	expect(draw(7)).not.toEqual(draw(8));
	for (const value of draw(7)) {
		expect(value).toBeGreaterThanOrEqual(0);
		expect(value).toBeLessThan(1);
	}
});

test("a strike lands on 50 % plus 4 points a level, held between 10 % and 90 %, and holding parries 15 points", () => {
	expect(hitChance(1, 1)).toBe(0.5);
	expect(hitChance(6, 1)).toBeCloseTo(0.7);
	expect(hitChance(1, 6)).toBeCloseTo(0.3);
	expect(hitChance(100, 1)).toBe(0.9);
	expect(hitChance(1, 100)).toBe(0.1);
	expect(hitChance(6, 1, true)).toBeCloseTo(0.55);
});

test("each weapon strikes on its own cadence and for its own damage, scaled by strength", () => {
	expect(strikeInterval("knife")).toBe(1.0);
	expect(strikeInterval("sword")).toBe(1.4);
	expect(strikeInterval("fists")).toBe(0.8);
	expect(strikeInterval("bite")).toBe(0.8);
	expect(strikeInterval("knife", 0.5)).toBe(2);
	expect(strikeDamage("knife", 10)).toBe(9);
	expect(strikeDamage("sword", 10)).toBe(14);
	expect(strikeDamage("fists", 10)).toBe(3);
	expect(strikeDamage("sword", 15)).toBe(21);
	// Quicker blows, about the same damage a second as the slower ones they replaced.
	for (const [weapon, before] of [
		["knife", 14 / 1.6],
		["sword", 22 / 2.2],
		["bite", 10 / 1.2],
	] as const)
		expect(
			strikeDamage(weapon, 10) / strikeInterval(weapon) / before,
		).toBeCloseTo(1, 0);
});

test("the part struck follows the odds: limbs first, a bite favouring the legs", () => {
	expect(drawPart(0.1, "knife", 0.2)).toBe("leftLeg");
	expect(drawPart(0.1, "knife", 0.8)).toBe("rightLeg");
	expect(drawPart(0.4, "knife", 0.2)).toBe("leftArm");
	expect(drawPart(0.7, "knife", 0.2)).toBe("torso");
	expect(drawPart(0.85, "knife", 0.2)).toBe("belly");
	expect(drawPart(0.95, "knife", 0.2)).toBe("head");
	expect(drawPart(0.45, "bite", 0.2)).toBe("leftLeg");
	expect(drawPart(0.6, "bite", 0.8)).toBe("rightArm");
});

test("a cut opens a bleeding wound that drains its part by a point an hour until it is bandaged", () => {
	const profile = fresh();
	const hit = wound(profile, "rightLeg", 10, true, 10);
	expect(hit).toEqual({
		part: "rightLeg",
		lost: 10,
		bleeding: true,
		dead: false,
	});
	expect(profile.health.rightLeg).toBe(90);
	// The scripted arm wound comes first; the new one follows it.
	expect(profile.wounds).toHaveLength(2);
	bleed(profile, 3);
	expect(profile.health.rightLeg).toBe(87);
	profile.wounds[1]!.bleeding = false;
	bleed(profile, 3);
	expect(profile.health.rightLeg).toBe(87);
});

test("a blow from fists bruises without bleeding, and a part cannot lose more than it has", () => {
	const profile = fresh();
	profile.health.leftArm = 4;
	const hit = wound(profile, "leftArm", 6, false, 10);
	expect(hit.lost).toBe(4);
	expect(hit.bleeding).toBe(false);
	expect(partOut(profile, "leftArm")).toBe(true);
	expect(partOut(profile, "rightArm")).toBe(false);
});

test("emptying the head, the torso or the belly kills", () => {
	const profile = fresh();
	expect(wound(profile, "torso", 50, true, 10).dead).toBe(false);
	expect(wound(profile, "torso", 50, true, 10).dead).toBe(true);
});

test("a member falls under a quarter of the body, or after one exchange that cost 30 points", () => {
	const profile = fresh();
	expect(isDown(profile)).toBe(false);
	expect(isDown(profile, 29)).toBe(false);
	expect(isDown(profile, 30)).toBe(true);
	for (const part of [
		"head",
		"torso",
		"belly",
		"rightArm",
		"rightLeg",
	] as const)
		profile.health[part] = 0;
	expect(isDown(profile)).toBe(true);
});

test("morale moves with the fight and stays between 0 and 100", () => {
	const profile = fresh();
	profile.needs.morale = 50;
	shake(profile, -4);
	expect(profile.needs.morale).toBe(46);
	shake(profile, -100);
	expect(profile.needs.morale).toBe(0);
	shake(profile, 500);
	expect(profile.needs.morale).toBe(100);
});

test("a fallen member can get up once the bleeding has stopped and the body is above the falling line", () => {
	const profile = fresh();
	expect(canRise(profile)).toBe(true);
	wound(profile, "belly", 20, true, 10);
	expect(canRise(profile)).toBe(false);
	for (const each of profile.wounds) each.bleeding = false;
	expect(canRise(profile)).toBe(true);
	for (const part of Object.keys(
		profile.health,
	) as (keyof typeof profile.health)[])
		profile.health[part] = 10;
	expect(canRise(profile)).toBe(false);
});

test("the wait for the next strike fills from 0 after a blow to 1 when the next is due, only while fighting", () => {
	expect(strikeProgress(10, 11, 1)).toBe(0);
	expect(strikeProgress(10.5, 11, 1)).toBeCloseTo(0.5);
	expect(strikeProgress(11, 11, 1)).toBe(1);
	// Due and nothing struck a moment later: nothing in reach, no longer fighting.
	expect(strikeProgress(11.2, 11, 1)).toBe(1);
	expect(strikeProgress(11.5, 11, 1)).toBeUndefined();
	// No strike yet.
	expect(strikeProgress(3, 0, 1)).toBeUndefined();
	// The same clock and due time read the same: the bar follows the simulation, not the frame rate.
	expect(strikeProgress(7.25, 8, 1.4)).toBe(strikeProgress(7.25, 8, 1.4));
});
