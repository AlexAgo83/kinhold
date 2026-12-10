import { expect, test } from "vitest";
import { startingProfile } from "./field-character";
import {
	armForce,
	canBeHelped,
	dropsWeapon,
	type Help,
	type Helper,
	helpTime,
	legPace,
	stepHelp,
} from "./wounds";

const fresh = () => startingProfile(10, "thistlewake", "scout");

test("a weapon arm under 40 strikes at 60 %, a leg under 40 walks at 60 %", () => {
	const profile = fresh();
	expect(armForce(profile)).toBe(1);
	expect(legPace(profile)).toBe(1);
	profile.health.rightArm = 39;
	profile.health.leftLeg = 20;
	expect(armForce(profile)).toBe(0.6);
	expect(legPace(profile)).toBe(0.6);
});

test("only a bad blow on the weapon arm, leaving it badly hurt, drops a blade", () => {
	const profile = fresh();
	profile.health.rightArm = 30;
	expect(dropsWeapon(profile, "sword", "rightArm", 14)).toBe(true);
	expect(dropsWeapon(profile, "sword", "rightArm", 5)).toBe(false);
	expect(dropsWeapon(profile, "sword", "leftArm", 14)).toBe(false);
	expect(dropsWeapon(profile, "fists", "rightArm", 14)).toBe(false);
	profile.health.rightArm = 60;
	expect(dropsWeapon(profile, "knife", "rightArm", 14)).toBe(false);
});

/** A fallen member at the origin and an ally a metre away. */
function pair(): Helper[] {
	const fallen = fresh();
	fallen.health.torso = 60;
	return [
		{ x: 0, y: 0, profile: fallen, down: true },
		{ x: 1, y: 0, profile: fresh(), down: false },
	];
}

test("an ally beside a fallen member helps them up in three seconds", () => {
	const members = pair();
	const helps = new Map<number, Help>();
	expect(stepHelp(helps, members, 10)).toEqual([]);
	expect(helps.get(0)).toEqual({ helper: 1, since: 10 });
	expect(stepHelp(helps, members, 10 + helpTime - 0.1)).toEqual([]);
	expect(stepHelp(helps, members, 10 + helpTime)).toEqual([
		{ member: 0, helper: 1 },
	]);
	expect(helps.size).toBe(0);
});

test("a blow on the helper, or the helper stepping away, stops the lift", () => {
	const members = pair();
	const helps = new Map<number, Help>();
	stepHelp(helps, members, 10);
	(members[1] as Helper).hitAt = 11;
	expect(stepHelp(helps, members, 11)).toEqual([]);
	expect(helps.size).toBe(0);
	// It starts again from nothing on the next step.
	stepHelp(helps, members, 12);
	expect(helps.get(0)?.since).toBe(12);
	(members[1] as Helper).x = 5;
	expect(stepHelp(helps, members, 13)).toEqual([]);
	expect(helps.size).toBe(0);
});

test("no one lifts a member on a broken leg, or with too little left of the body", () => {
	const members = pair();
	const helps = new Map<number, Help>();
	(members[0] as Helper).profile.health.leftLeg = 0;
	expect(canBeHelped((members[0] as Helper).profile)).toBe(false);
	stepHelp(helps, members, 1);
	expect(helps.size).toBe(0);
	const wrecked = fresh();
	for (const part of Object.keys(
		wrecked.health,
	) as (keyof typeof wrecked.health)[])
		wrecked.health[part] = part === "head" ? 30 : 10;
	expect(canBeHelped(wrecked)).toBe(false);
});
