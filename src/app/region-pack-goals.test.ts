import { expect, test } from "vitest";
import { startingProfile } from "../sim/field-character";
import { bandits, type Dog, ditchdogs } from "../sim/pack";
import { fleePace } from "../sim/pack-flight";
import { chasePace, memberAim, memberGoals } from "./region-pack-goals";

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

test("an attacker who cannot run, or one with the fleer out of sight, does not chase", () => {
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
			[{ x: 0, y: -21 }],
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

/** A wolf at `y` metres north, biting (standing) or hunting east. */
const wolf = (y: number, state: Dog["state"] = "bite"): Dog => ({
	...(ditchdogs({ x: 0, y }, 1)[0] as Dog),
	state,
	heading: Math.PI / 2,
});

test("an attacker keeps its target until it falls, even with another one nearer", () => {
	const first = wolf(3);
	const second = wolf(5);
	const aim = memberAim();
	const { targets } = aim;
	const goal = () =>
		memberGoals(
			[first, second],
			[{ x: 0, y: 0 }],
			["attack"],
			() => false,
			() => 4,
			aim,
		)[0];
	expect(goal()?.y).toBeLessThan(3);
	second.y = 2.5;
	expect(goal()?.y).toBeLessThan(3);
	expect(targets.get(0)).toBe(first);
	first.state = "dead";
	goal();
	expect(targets.get(0)).toBe(second);
	expect(
		memberGoals(
			[second],
			[{ x: 0, y: 0 }],
			["hold"],
			() => false,
			() => 4,
			aim,
		)[0],
	).toBeUndefined();
	expect(targets.has(0)).toBe(false);
});

test("an attacker aims where a running target will be, and follows a fleer past the old 12 m", () => {
	const [goal] = memberGoals(
		[wolf(6, "chase")],
		[{ x: 0, y: 0 }],
		["attack"],
		() => false,
		() => 6,
	);
	expect(goal?.x).toBeGreaterThan(3);
	const [far] = memberGoals(
		[fleer(22.5)],
		[{ x: 0, y: -15 }],
		["attack"],
		() => false,
		() => 9,
	);
	expect(far?.y).toBeCloseTo(5 + fleePace(fleer(22.5)));
});

test("a member whose target is within reach holds its place, and only one standing on another moves", () => {
	const wolf = (y: number): Dog => ({
		...(ditchdogs({ x: 0, y }, 1)[0] as Dog),
		state: "chase",
	});
	const goals = (dog: Dog, places: { x: number; y: number }[]) =>
		memberGoals(
			[dog],
			places,
			places.map(() => "attack" as const),
			() => false,
		);
	// A bite reaches 2.1 m: a wolf 2 m off is already close enough, one 3 m off is not.
	expect(goals(wolf(2), [{ x: 0, y: 0 }])[0]).toBeUndefined();
	expect(goals(wolf(3), [{ x: 0, y: 0 }])[0]).toBeDefined();
	// Two members on one spot do not both stay.
	const stacked = goals(wolf(2), [
		{ x: 0, y: 0 },
		{ x: 0, y: 0 },
	]);
	expect(stacked.every(Boolean)).toBe(true);
});

/** Members on the attack in a row at y = 0, and two raiders 3 m north. */
function lineUp(count: number) {
	const raiders = bandits({ x: 2, y: 3 }, 1, 2);
	const places = Array.from({ length: count }, (_, index) => ({
		x: index * 2,
		y: 0,
	}));
	const aim = memberAim();
	const goals = () =>
		memberGoals(
			raiders,
			places,
			places.map(() => "attack" as const),
			() => false,
			() => 4,
			aim,
		);
	return { raiders, aim, goals };
}

test("three members on two raiders: outnumbering, nobody waits and one raider takes two", () => {
	const { aim, goals } = lineUp(3);
	goals();
	expect(aim.targets.size).toBe(3);
	expect(aim.waiting.size).toBe(0);
	expect(new Set(aim.targets.values()).size).toBe(2);
});

test("two members on two raiders: one each, as before", () => {
	const { aim, goals } = lineUp(2);
	goals();
	expect(aim.targets.size).toBe(2);
	expect(new Set(aim.targets.values()).size).toBe(2);
});

test("a member with every place taken circles the ring, and steps into the place of one who reels", () => {
	const { aim, goals } = lineUp(5);
	goals();
	expect(aim.targets.size).toBe(4);
	const [waiter] = [...aim.waiting.keys()];
	expect(waiter).toBeDefined();
	expect(goals()[waiter as number]).toBeDefined();
	const [reeler, target] = [...aim.targets.entries()][0] as [number, Dog];
	aim.clock = 1;
	aim.hits.set(reeler, 1);
	goals();
	expect(aim.targets.get(waiter as number)).toBe(target);
	expect(aim.waiting.has(waiter as number)).toBe(false);
});
