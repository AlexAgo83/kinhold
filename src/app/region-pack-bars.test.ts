import { expect, test } from "vitest";
import { startingProfile } from "../sim/field-character";

/** A starting member made whole: the starting scenario leaves a wound. */
const whole = () => {
	const profile = startingProfile(10, "thistlewake", "scout");
	for (const part of Object.keys(
		profile.health,
	) as (keyof typeof profile.health)[])
		profile.health[part] = 100;
	profile.wounds = [];
	return profile;
};

import type { Dog } from "../sim/pack";
import { bars } from "./region-pack-effects";

const dog = (state: Dog["state"], health = 75): Dog => ({
	x: 0,
	y: 0,
	heading: 0,
	health,
	maxHealth: 75,
	melee: 6,
	parry: 3,
	state,
	next: 0,
});

const run = (dogs: Dog[], profile = whole()) => {
	const session = {
		translator: () => ({ formatMessage: (key: string) => key }),
		view: () => ({
			dogMarkers: () => dogs.map(() => ({ x: 10, y: 10, visible: true })),
			markers: () => [{ x: 20, y: 20, visible: true }],
		}),
	} as unknown as Parameters<typeof bars>[0];
	const company = [
		{
			fieldCharacter: { save: () => ({ profile, inventory: { items: [] } }) },
			orders: { down: false },
		},
	] as unknown as Parameters<typeof bars>[2];
	return bars(session, dogs, company, new Set(), 0, [0]);
};

test("only hostiles in the fight or hurt carry a bar", () => {
	const list = run([dog("chase"), dog("roam"), dog("roam", 40), dog("lurk")]);
	expect(list.map(({ key }) => key)).toEqual(["dog-0", "dog-2"]);
});

test("a whole member out of the fight has no bar; a badly hurt arm or leg marks it", () => {
	expect(run([]).some(({ key }) => key === "member-0")).toBe(false);
	const profile = whole();
	profile.health.leftLeg = 30;
	const leg = run([], profile).find(({ key }) => key === "member-0");
	expect(leg?.weak).toBe("leg");
	expect(leg?.name).toContain("hudFloatWeakLeg");
	profile.health.rightArm = 39;
	expect(run([], profile).find(({ key }) => key === "member-0")?.weak).toBe(
		"arm",
	);
	profile.health.rightArm = 40;
	profile.health.leftLeg = 40;
	expect(
		run([], profile).find(({ key }) => key === "member-0")?.weak,
	).toBeUndefined();
});
