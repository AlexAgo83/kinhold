import { expect, test } from "vitest";
import { startingProfile } from "./field-character";
import type { Gait } from "./field-orders";
import { type Dog, type PackEvent, type Prey, stepPack } from "./pack";
import { aggro } from "./pack-roam";
import {
	cellBand,
	retireRoamers,
	roamCell,
	spawnRoamers,
} from "./pack-roamers";
import { seededRandom } from "./random";

const member = (x: number, y: number, gait: Gait = "walk"): Prey => ({
	x,
	y,
	profile: startingProfile(10, "thistlewake", "scout"),
	weapon: "knife",
	stance: "attack",
	down: false,
	gait,
});
/** The first square near the origin that holds a band of the given kind on that day. */
const findBand = (seed: number, day: number, wolves: boolean) => {
	for (let cx = -6; cx <= 6; cx++)
		for (let cy = -6; cy <= 6; cy++) {
			const band = cellBand(seed, day, cx, cy);
			if (band && band[0]?.kind === (wolves ? undefined : "bandit"))
				return band;
		}
	throw new Error("no band");
};

test("bands are drawn from the world seed, the day and the square, and the same three give the same band", () => {
	const draw = (seed: number, day: number) =>
		JSON.stringify(
			Array.from({ length: 64 }, (_, cell) =>
				cellBand(seed, day, (cell % 8) - 4, Math.floor(cell / 8) - 4),
			),
		);
	expect(draw(7, 2)).toBe(draw(7, 2));
	expect(draw(7, 2)).not.toBe(draw(7, 3));
	expect(draw(7, 2)).not.toBe(draw(8, 2));
	const band = findBand(7, 2, true);
	expect(band.every((dog) => dog.state === "roam")).toBe(true);
	expect(new Set(band.map((dog) => dog.band)).size).toBe(1);
	const raiders = findBand(7, 2, false);
	expect(new Set(raiders.map((dog) => dog.seed)).size).toBe(raiders.length);
});

test("bands come out of sight around the company, once a square a day, on walkable ground, never crowding the world", () => {
	const dogs: Dog[] = [];
	const done = new Set<string>();
	spawnRoamers(dogs, [{ x: 0, y: 0 }], 11, 1, done);
	expect(dogs.length).toBeGreaterThan(0);
	expect(dogs.length).toBeLessThanOrEqual(9);
	for (const dog of dogs) {
		expect(Math.hypot(dog.x, dog.y)).toBeGreaterThanOrEqual(45 - 2.4 * 2);
		expect(dog.state).toBe(dog.kind === "deer" ? "graze" : "roam");
	}
	const count = dogs.length;
	spawnRoamers(dogs, [{ x: 0, y: 0 }], 11, 1, done);
	expect(dogs.length).toBe(count);
	// Nothing comes onto ground that cannot be walked.
	const dry: Dog[] = [];
	spawnRoamers(dry, [{ x: 0, y: 0 }], 11, 1, new Set(), () => false);
	expect(dry).toEqual([]);
	// A newcomer takes the place of one that has gone; the dead keep theirs.
	const old = dogs.map((dog) => ({ ...dog }));
	for (const dog of old) dog.state = "gone";
	(old[0] as Dog).state = "dead";
	spawnRoamers(old, [{ x: 10 * roamCell, y: 0 }], 11, 1, new Set());
	// Every gone place is taken before the list grows.
	expect(
		old.length === count || old.every(({ state }) => state !== "gone"),
	).toBe(true);
	expect(old[0]?.state).toBe("dead");
	// One far from every member leaves.
	retireRoamers(old, [{ x: 1e4, y: 0 }]);
	expect(old.filter(({ state }) => state === "roam")).toEqual([]);
});

test("a wanderer roams while no one is near, and stays on walkable ground", () => {
	const band = findBand(5, 0, true);
	const start = band.map(({ x, y }) => ({ x, y }));
	const random = seededRandom(1);
	const walkable = (x: number) => x > (start[0]?.x ?? 0) - 40;
	for (let step = 1; step <= 200; step++)
		stepPack(band, [], step * 0.1, 0.1, random, 12, [], walkable);
	expect(band.every((dog) => dog.state === "roam")).toBe(true);
	const moved = band.map((dog, index) =>
		Math.hypot(dog.x - (start[index]?.x ?? 0), dog.y - (start[index]?.y ?? 0)),
	);
	expect(Math.max(...moved)).toBeGreaterThan(5);
	expect(band.every((dog) => walkable(dog.x))).toBe(true);
});

test("a wanderer turns on a member within its noticing distance, nearer for one who sneaks", () => {
	const [wolf] = findBand(5, 0, true) as [Dog];
	// The members of this test are scouts, so their Stealth level shortens the distance too.
	const level = member(0, 0, "walk").profile.stats.stealth.level;
	const aggroOf = (gait: Gait) => aggro(wolf, gait, level);
	expect(aggroOf("sneak")).toBeLessThan(aggroOf("walk"));
	expect(aggroOf("walk")).toBeLessThan(aggroOf("run"));
	const meet = (gait: Gait, distance: number) => {
		const dog: Dog = { ...wolf, band: 1, bound: undefined, rest: undefined };
		const prey = member(dog.x + distance, dog.y, gait);
		stepPack([dog], [prey], 1, 0.1, seededRandom(2), 12, [0]);
		return dog.state;
	};
	const between = (aggroOf("sneak") + aggroOf("walk")) / 2;
	expect(meet("walk", between)).toBe("chase");
	expect(meet("sneak", between)).toBe("roam");
	expect(meet("run", aggroOf("run") - 0.5)).toBe("chase");
	expect(meet("walk", aggroOf("walk") + 0.5)).toBe("roam");
});

test("wandering wolves and raiders that meet fight each other until one side gives way", () => {
	const wolves = findBand(5, 0, true).map((dog) => ({ ...dog, x: 0, y: 0 }));
	const raiders = findBand(5, 0, false).map((dog) => ({ ...dog, x: 8, y: 0 }));
	const dogs = [...wolves, ...raiders];
	stepPack(dogs, [], 0.1, 0.1, seededRandom(3), 12, []);
	expect(
		dogs.every((dog) => dog.state === "chase" && dog.foe !== undefined),
	).toBe(true);
	const random = seededRandom(4);
	const events: PackEvent[] = [];
	const over = () =>
		events.some((e) => e.type === "flee" || e.type === "broken");
	for (let step = 2; step < 600 && !over(); step++)
		events.push(...stepPack(dogs, [], step * 0.1, 0.1, random, 12, []));
	expect(events.some((event) => event.type === "clash" && event.hit)).toBe(
		true,
	);
	expect(over()).toBe(true);
});

test("a higher Stealth level shortens the distance a wanderer notices a member from", () => {
	const [wolf] = findBand(5, 0, true) as [Dog];
	expect(aggro(wolf, "walk", 100)).toBeCloseTo(aggro(wolf, "walk", 0) * 0.6);
	expect(aggro(wolf, "walk", 100)).toBeLessThan(aggro(wolf, "walk", 1));
	// Level 1 is almost unchanged, and it is the default.
	expect(aggro(wolf, "walk", 1)).toBe(aggro(wolf, "walk"));
	expect(aggro(wolf, "walk", 1) / aggro(wolf, "walk", 0)).toBeGreaterThan(0.99);
});
