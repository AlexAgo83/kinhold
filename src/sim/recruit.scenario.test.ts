import { expect, test } from "vitest";
import { startingProfile } from "./field-character";
import { bandits } from "./npc";
import { type Dog, type Prey, stepPack } from "./pack";
import { seededRandom } from "./random";
import {
	beaten,
	heeds,
	loyalty,
	offer,
	recruitName,
	spare,
	trail,
} from "./recruit";

const member = (x: number, morale = 60): Prey => {
	const profile = startingProfile(10, "thistlewake", "scout");
	profile.needs.morale = morale;
	return { x, y: 0, profile, weapon: "sword", stance: "attack", down: false };
};

/** A raider broken and fleeing at `x`, its morale at `morale`. */
const broken = (x: number, morale: number): Dog => {
	const dog = bandits({ x, y: 0 }, 1, 1)[0] as Dog;
	dog.state = "flee";
	(dog.profile as NonNullable<Dog["profile"]>).needs.morale = morale;
	return dog;
};

test("a raider is beaten when it flees with a standing member within three metres", () => {
	const company = [member(0)];
	expect(beaten(broken(2.5, 30), company)).toBe(true);
	expect(beaten(broken(3.5, 30), company)).toBe(false);
	expect(beaten({ ...broken(2, 30), state: "chase" }, company)).toBe(false);
	expect(beaten(broken(2, 30), [{ ...member(0), down: true }])).toBe(false);
});

test("a spared raider stands: it no longer fights, and the fight is over without it", () => {
	const company = [member(0)];
	const dog = broken(1, 30);
	spare(dog);
	const next = [0];
	const random = seededRandom(3);
	const events = [];
	for (let clock = 0.1; clock < 5; clock += 0.1)
		events.push(...stepPack([dog], company, clock, 0.1, random, 12, next));
	expect(events).toEqual([]);
	expect({ x: dog.x, y: dog.y }).toEqual({ x: 1, y: 0 });
	expect(beaten(dog, company)).toBe(false);
});

test("a shaken spared raider joins a company that holds", () => {
	const dog = broken(1, 30);
	spare(dog);
	expect(offer(dog, [member(0), member(2, 20)])).toBe("accept");
});

test("a raider that still has its nerve refuses, flees and is never spared again", () => {
	const company = [member(0)];
	const dog = broken(1, 50);
	spare(dog);
	expect(offer(dog, company)).toBe("refuse");
	expect(dog.state).toBe("flee");
	expect(dog.spared).toBe(false);
	expect(beaten(dog, company)).toBe(false);
});

test("no raider joins a company that is breaking itself", () => {
	const dog = broken(1, 10);
	spare(dog);
	expect(offer(dog, [member(0), member(2, 12)])).toBe("refuse");
});

test("a company of six has no room: the raider stays spared, to be asked later", () => {
	const dog = broken(1, 10);
	spare(dog);
	const six = Array.from({ length: 6 }, (_, index) => member(index));
	expect(offer(dog, six)).toBe("full");
	expect(dog.spared).toBe(true);
	expect(offer(dog, six.slice(1))).toBe("accept");
});

test("a recruit's loyalty starts at 20 and drifts toward its morale a point an hour", () => {
	expect(loyalty(undefined, 60, 0)).toBe(20);
	expect(loyalty(20, 60, 5)).toBe(25);
	expect(loyalty(58, 60, 5)).toBe(60);
	expect(loyalty(30, 10, 4)).toBe(26);
	expect(recruitName(8011)).toBe(recruitName(8011));
});

test("a spared raider walks after the company while it waits, and stands once near", () => {
	const company = [member(0)];
	const dog = broken(10, 30);
	spare(dog);
	for (let time = 0; time < 10; time += 0.1) trail(dog, company, 0.1);
	expect(dog.x).toBeCloseTo(2.5, 1);
	expect(dog.state).toBe("roam");
	const stood = dog.x;
	trail(dog, company, 1);
	expect(dog.x).toBe(stood);
	// It follows the member still standing, not the one down.
	const far = broken(10, 30);
	spare(far);
	for (let time = 0; time < 30; time += 0.1)
		trail(far, [{ ...member(5), down: true }, member(-20)], 0.1);
	expect(far.x).toBeCloseTo(-17.5, 1);
});

test("a raider that refused walks away from the company", () => {
	const company = [member(0)];
	const dog = broken(1, 50);
	spare(dog);
	expect(offer(dog, company)).toBe("refuse");
	const random = seededRandom(5);
	for (let clock = 0.1; clock < 3; clock += 0.1)
		stepPack([dog], company, clock, 0.1, random, 12, [0]);
	expect(dog.x).toBeGreaterThan(4);
});

test("a recruit low in loyalty and morale refuses orders; the founders always heed", () => {
	expect(heeds(undefined, 0)).toBe(true);
	expect(heeds(20, 5)).toBe(true);
	expect(heeds(14, 35)).toBe(true);
	expect(heeds(14, 20)).toBe(false);
	// A newcomer kept low six hours slips under the line and stops taking orders.
	const slipped = loyalty(20, 10, 6);
	expect(slipped).toBeLessThan(15);
	expect(heeds(slipped, 10)).toBe(false);
});
