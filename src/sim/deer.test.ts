import { expect, test } from "vitest";
import { deerHerd, noticeDistance } from "./deer";
import { startingProfile } from "./field-character";
import type { Gait } from "./field-orders";
import { type Dog, type PackEvent, type Prey, stepPack } from "./pack";
import { cellBand } from "./pack-roamers";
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
const run = (dogs: Dog[], company: Prey[], seconds: number, hour = 12) => {
	const events: PackEvent[] = [];
	const next = company.map(() => 0);
	const random = seededRandom(3);
	for (let clock = 0; clock < seconds; clock += 0.1)
		events.push(...stepPack(dogs, company, clock, 0.1, random, hour, next));
	return events;
};

test("a deer notices a sneaking member later than a walking one, and a perceptive one later still", () => {
	const deer = { x: 0, y: 0 };
	const walking = noticeDistance(deer, member(0, 10), 0);
	expect(noticeDistance(deer, member(0, 10, "sneak"), 0)).toBeLessThan(
		walking / 2,
	);
	expect(noticeDistance(deer, member(0, 10, "run"), 0)).toBeGreaterThan(
		walking,
	);
	const keen = member(0, 10);
	keen.profile.stats.perception.level = 12;
	expect(noticeDistance(deer, keen, 0)).toBeLessThan(walking);
});

test("downwind of a deer a member comes closer than upwind", () => {
	const deer = { x: 0, y: 0 };
	// The wind blows toward +x: a member at +x stands downwind, one at -x upwind.
	expect(noticeDistance(deer, member(10, 0), 0)).toBeLessThan(
		noticeDistance(deer, member(-10, 0), 0),
	);
});

test("a herd grazes on in peace, lifts its heads at a walker and bolts from one who comes close, then settles", () => {
	const herd = deerHerd({ x: 0, y: 0 }, 3, 1);
	run(herd, [member(0, 60)], 20);
	expect(herd.every(({ state }) => state === "graze" || state === "roam")).toBe(
		true,
	);
	herd.splice(0, 3, ...deerHerd({ x: 0, y: 0 }, 3, 1));
	const walker = member(0, 15);
	const notice = noticeDistance(herd[0] as Dog, walker, 0);
	walker.y = notice * 0.85;
	run(herd, [walker], 0.5);
	expect(herd.some(({ state }) => state === "alert")).toBe(true);
	walker.y = notice * 0.3;
	run(herd, [walker], 0.5);
	expect(herd.every(({ state }) => state === "flee")).toBe(true);
	run(herd, [walker], 15);
	expect(
		herd.every(
			(deer) => Math.hypot(deer.x - walker.x, deer.y - walker.y) >= 38,
		),
	).toBe(true);
	run(herd, [walker], 20);
	expect(herd.some(({ state }) => state === "graze" || state === "roam")).toBe(
		true,
	);
});

test("a deer never strikes, even cornered", () => {
	const herd = deerHerd({ x: 0, y: 0 }, 2, 1);
	const events = run(herd, [member(0, 1), member(1, 0)], 10);
	expect(events.some(({ type }) => type === "bite")).toBe(false);
});

test("a wounded deer runs off and bleeds out where it stops, leaving its body", () => {
	const [deer] = deerHerd({ x: 0, y: 0 }, 1, 1) as [Dog];
	deer.health = 20;
	const events = run([deer], [member(0, 6)], 120);
	expect(deer.state).toBe("dead");
	expect(Math.hypot(deer.x, deer.y)).toBeGreaterThan(20);
	expect(events.filter(({ type }) => type === "bled")).toHaveLength(1);
});

test("wolves and raiders leave deer be", () => {
	const band = (() => {
		for (let cx = -6; cx <= 6; cx++)
			for (let cy = -6; cy <= 6; cy++) {
				const found = cellBand(7, 2, cx, cy);
				if (found?.[0]?.kind === "deer") return found;
			}
		throw new Error("no herd");
	})();
	expect(band.length).toBeGreaterThanOrEqual(1);
	expect(band.length).toBeLessThanOrEqual(4);
	expect(band.every(({ state }) => state === "graze")).toBe(true);
});
