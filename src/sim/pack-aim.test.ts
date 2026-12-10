import { expect, test } from "vitest";
import { startingProfile } from "./field-character";
import { bandits, type Dog, type Prey, stepPack } from "./pack";
import {
	addThreat,
	type Candidate,
	choose,
	claimPlace,
	fadeThreat,
	placePoint,
	places,
	servingOrder,
	type Threat,
	threatSwitch,
	waitPoint,
} from "./pack-aim";
import { seededRandom } from "./random";

const candidate = (x: number, load = 0, cap = 1, wound = 0): Candidate => ({
	x,
	y: 0,
	load,
	cap,
	wound,
	range: 20,
});

test("every opponent gets an attacker before any gets a second, then the most wounded draws the extras", () => {
	// The nearest already has one: the farther, free one is taken.
	expect(choose({ x: 0, y: 0 }, [candidate(1, 1, 2), candidate(9)])).toBe(1);
	// All have one: the cheaper by distance and load, with wounds counting nearer.
	const both = [candidate(2, 1, 2), candidate(5, 1, 2, 1)];
	expect(choose({ x: 0, y: 0 }, both)).toBe(1);
	expect(choose({ x: 0, y: 0 }, [candidate(2, 1, 2), candidate(5, 1, 2)])).toBe(
		0,
	);
	// Full or out of range: none.
	expect(choose({ x: 0, y: 0 }, [candidate(1, 1), candidate(30)])).toBe(
		undefined,
	);
	// A man takes one attacker, a wolf two, one while it strikes or reels.
	expect([places(false), places(true), places(true, true)]).toEqual([1, 2, 1]);
});

test("a fighter turns to the enemy that hurts it most only past 1.5 times, two seconds apart, and to an open one", () => {
	const threat: Threat = {};
	addThreat(threat, 0, 10);
	addThreat(threat, 1, 14);
	const open = () => true;
	expect(threatSwitch(0, threat, 5, undefined, open)).toBeUndefined();
	addThreat(threat, 1, 2);
	expect(threatSwitch(0, threat, 5, undefined, open)).toBe(1);
	expect(threatSwitch(0, threat, 5, 4, open)).toBeUndefined();
	expect(threatSwitch(0, threat, 5, undefined, (enemy) => enemy !== 1)).toBe(
		undefined,
	);
	// It fades by half in three seconds, and what is left of nothing goes.
	fadeThreat(threat, 3);
	expect(threat[1]).toBeCloseTo(8);
	fadeThreat(threat, 60);
	expect(threat).toEqual({});
});

test("places sit at fixed bearings: an attacker keeps its own, takes the nearest free one, and a waiter stays outside reach", () => {
	const target = { x: 0, y: 0 };
	expect(placePoint(target, 0, 6, 2).y).toBeCloseTo(2);
	expect(placePoint(target, 3, 6, 2).y).toBeCloseTo(-2);
	// From the south-east, the free place nearest it.
	const from = { x: 3, y: -2 };
	expect(claimPlace(target, from, new Set(), 6, 2)).toBe(2);
	expect(claimPlace(target, from, new Set([2]), 6, 2)).toBe(3);
	// Its own place holds while nobody else takes it, even as it moves round.
	expect(claimPlace(target, { x: -3, y: 2 }, new Set([2]), 6, 2, 0)).toBe(0);
	// Moved on from a taken place, it takes the free one next to it.
	expect(claimPlace(target, from, new Set([1]), 6, 2, 1)).toBe(0);
	const waiting = waitPoint(target, { x: 0, y: 1 }, 1.8);
	expect(waiting.y).toBeCloseTo(4.3);
	// From further off it closes in to the ring; on the ring it stays.
	expect(waitPoint(target, { x: 0, y: 9 }, 1.8).y).toBeCloseTo(4.3);
	expect(waitPoint(target, { x: 0, y: 4.3 }, 1.8)).toEqual({ x: 0, y: 4.3 });
	// The longest waiting is served first, then the nearest.
	const order = [0, 1, 2].sort(
		servingOrder(
			(index) => [undefined, 4, 2][index],
			(index) => [1, 9, 9][index] ?? 0,
		),
	);
	expect(order).toEqual([2, 1, 0]);
});

const member = (x: number, y: number): Prey => ({
	x,
	y,
	profile: startingProfile(10, "thistlewake", "scout"),
	weapon: "knife",
	stance: "attack",
	down: false,
});

/** Runs `raiders` against `company` for `seconds` of fight clock from `start`, members holding still. */
function fight(raiders: Dog[], company: Prey[], seconds: number, start = 0.1) {
	const random = seededRandom(2);
	const next = company.map(() => 99);
	let clock = start;
	for (; clock < start + seconds; clock += 0.1)
		stepPack(raiders, company, clock, 0.1, random, 12, next);
	return { clock, random, next };
}

test("three raiders on two members: outnumbering, every raider hunts and one member takes two", () => {
	const company = [member(0, 0), member(4, 0)];
	const raiders = bandits({ x: 2, y: 8 }, 1, 3);
	fight(raiders, company, 5);
	expect(raiders.every((dog) => dog.prey !== undefined)).toBe(true);
	expect(raiders.every((dog) => dog.waitSince === undefined)).toBe(true);
	expect(new Set(raiders.map((dog) => dog.prey)).size).toBe(2);
});

test("two raiders on two members: one each, as before", () => {
	const company = [member(0, 0), member(4, 0)];
	const raiders = bandits({ x: 2, y: 8 }, 1, 2);
	fight(raiders, company, 5);
	expect(raiders.map((dog) => dog.prey).sort()).toEqual([0, 1]);
});

test("a raider with every place taken circles the ring facing its prey, and steps in when a hunter reels or falls", () => {
	// Five on two: two places on each member, the fifth waits.
	const company = [member(0, 0), member(4, 0)];
	const raiders = bandits({ x: 2, y: 8 }, 1, 5);
	const { clock, random, next } = fight(raiders, company, 5);
	const waiter = raiders.find((dog) => dog.prey === undefined) as Dog;
	expect(raiders.filter((dog) => dog.prey !== undefined)).toHaveLength(4);
	expect(waiter.waitSince).toBeDefined();
	const before = { x: waiter.x, y: waiter.y };
	stepPack(raiders, company, clock, 0.1, random, 12, next);
	expect(waiter.circling).toBe(true);
	expect(Math.hypot(waiter.x - before.x, waiter.y - before.y)).toBeGreaterThan(
		0.05,
	);
	const nearest = Math.min(
		...company.map((one) => Math.hypot(one.x - waiter.x, one.y - waiter.y)),
	);
	expect(nearest).toBeGreaterThan(1.8 + 2);
	const facing = company.find(
		(one) => Math.hypot(one.x - waiter.x, one.y - waiter.y) === nearest,
	) as Prey;
	expect(
		Math.cos(
			waiter.heading - Math.atan2(facing.x - waiter.x, facing.y - waiter.y),
		),
	).toBeGreaterThan(0.95);
	// A hunter reels from a blow: the waiter steps into its place on the same member.
	const reeler = raiders.find(
		(dog) => dog !== waiter && dog.prey !== undefined,
	) as Dog;
	reeler.hitAt = clock + 0.1;
	stepPack(raiders, company, clock + 0.1, 0.1, random, 12, next);
	expect(waiter.prey).toBe(reeler.prey);
	expect(waiter.circling).toBeUndefined();
});

test("a raider hit by a member it does not hunt turns on them once their blows outweigh its prey's", () => {
	const company = [member(0, 0), member(0, -3)];
	const [raider] = bandits({ x: 0, y: 1.6 }, 1, 1) as [Dog];
	raider.prey = 0;
	raider.threat = { 1: 20 };
	stepPack([raider], company, 1, 0.1, seededRandom(1), 12, [99, 99]);
	expect(raider.prey).toBe(1);
	expect(raider.switched).toBe(1);
	// Not again within two seconds.
	raider.threat = { 0: 40, 1: 1 };
	stepPack([raider], company, 2, 0.1, seededRandom(1), 12, [99, 99]);
	expect(raider.prey).toBe(1);
});

test("a fighter reeling from a blow does not parry", () => {
	const company = [member(0, 0)];
	const strikes = (reeling: boolean) => {
		let hits = 0;
		for (let seed = 0; seed < 200; seed++) {
			const [raider] = bandits({ x: 0, y: 1.6 }, 1, 1) as [Dog];
			raider.parry = 30;
			raider.hitAt = reeling ? 0.9 : undefined;
			const events = stepPack(
				[raider],
				company,
				1,
				0.1,
				seededRandom(seed),
				12,
				[0],
			);
			hits += events.filter((e) => e.type === "strike" && e.hit).length;
		}
		return hits;
	};
	expect(strikes(true)).toBeGreaterThan(strikes(false) * 2);
});
