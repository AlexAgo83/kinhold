import { expect, test } from "vitest";
import { bandits, ditchdogs, type PackEvent, stepPack } from "./pack";
import { seededRandom } from "./random";

/** A brawl of raiders and a pack, for the first twelve seconds or the whole minute. */
function brawl(seed: number, seconds = 60) {
	const dogs = [...ditchdogs({ x: 0, y: 0 }), ...bandits({ x: 8, y: 0 }, 1)];
	const random = seededRandom(seed);
	const events: PackEvent[] = [];
	let clock = 0;
	while (clock < seconds) {
		clock += 0.2;
		events.push(...stepPack(dogs, [], clock, 0.2, random, 20, []));
	}
	return { dogs, events };
}

test("over a whole minute, raiders and dogs fight each other until one side runs", () => {
	const { dogs, events } = brawl(4);
	const clashes = events.filter((event) => event.type === "clash");
	expect(clashes.length).toBeGreaterThan(0);
	// The beaten group runs or falls; the other keeps the field.
	expect(events.some((event) => event.type === "flee")).toBe(true);
	expect(dogs.some(({ health, maxHealth }) => health < maxHealth)).toBe(true);
	// Every foe struck, all minute long, is of the other kind.
	for (const event of clashes)
		if (event.type === "clash")
			expect(Boolean(dogs[event.dog]?.kind)).not.toBe(
				Boolean(dogs[event.foe]?.kind),
			);
});

test("the same seed gives the same whole minute of brawl", () => {
	expect(brawl(9).events).toEqual(brawl(9).events);
});

// The first twelve seconds hold the whole story: the first clash comes at 0.4 s and the first flight
// under 6 s.
test("raiders and dogs on the same field fight each other until one side runs", () => {
	const { dogs, events } = brawl(4, 12);
	const clashes = events.filter((event) => event.type === "clash");
	expect(clashes.length).toBeGreaterThan(0);
	// The beaten group runs or falls; the other keeps the field.
	expect(events.some((event) => event.type === "flee")).toBe(true);
	expect(dogs.some(({ health, maxHealth }) => health < maxHealth)).toBe(true);
	// Every foe struck is of the other kind.
	for (const event of clashes)
		if (event.type === "clash")
			expect(Boolean(dogs[event.dog]?.kind)).not.toBe(
				Boolean(dogs[event.foe]?.kind),
			);
});

test("the same seed gives the same brawl", () => {
	const first = brawl(9, 12).events;
	expect(first.some((event) => event.type === "clash")).toBe(true);
	expect(brawl(9, 12).events).toEqual(first);
});
