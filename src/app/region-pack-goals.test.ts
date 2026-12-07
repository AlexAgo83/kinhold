import { expect, test } from "vitest";
import { startingProfile } from "../sim/field-character";
import { type Dog, ditchdogs } from "../sim/pack";
import { fleePace } from "../sim/pack-flight";
import { chasePace, memberGoals } from "./region-pack-goals";

/** A wolf 5 m north of the member, running north, its legs hurt by `legs` points. */
const fleer = (legs: number): Dog => ({
	...(ditchdogs({ x: 0, y: 5 }, 1)[0] as Dog),
	state: "flee",
	legs,
});

test("an attacker runs to where a fleer it can outrun will be, and lets a faster one go", () => {
	const lame = fleer(22.5);
	const [goal] = memberGoals(
		[lame],
		[{ x: 0, y: 0 }],
		["attack"],
		() => false,
		() => 4.2,
	);
	expect(goal?.x).toBeCloseTo(0);
	expect(goal?.y).toBeCloseTo(5 + fleePace(lame));
	const sound = fleer(0);
	expect(
		memberGoals(
			[sound],
			[{ x: 0, y: 0 }],
			["attack"],
			() => false,
			() => 4.2,
		)[0],
	).toBeUndefined();
});

test("an attacker who cannot run, or one too far behind, does not chase", () => {
	expect(
		memberGoals(
			[fleer(22.5)],
			[{ x: 0, y: 0 }],
			["attack"],
			() => false,
			() => 0,
		)[0],
	).toBeUndefined();
	expect(
		memberGoals(
			[fleer(22.5)],
			[{ x: 0, y: -20 }],
			["attack"],
			() => false,
			() => 9,
		)[0],
	).toBeUndefined();
	expect(
		memberGoals(
			[fleer(22.5)],
			[{ x: 0, y: 0 }],
			["hold"],
			() => false,
			() => 9,
		)[0],
	).toBeUndefined();
});

test("a member runs after fleers at their gait's pace, and not on a hurt leg or another stance", () => {
	const profile = startingProfile(10, "thistlewake", "scout");
	const member = {
		fieldCharacter: {
			save: () => ({ profile, inventory: { width: 6, height: 4, items: [] } }),
			paceFactor: () => 1,
		},
		orders: { gait: "run" as const },
	};
	expect(chasePace(member, "attack")).toBeCloseTo(9.6);
	expect(chasePace(member, "hold")).toBe(0);
	expect(chasePace(undefined)).toBe(0);
	profile.health.leftLeg = 40;
	expect(chasePace(member, "attack")).toBe(0);
});
