import { expect, test } from "vitest";
import { deerHerd, noticeDistance } from "./deer";
import { startingProfile } from "./field-character";
import type { Gait } from "./field-orders";
import { type Dog, type PackEvent, type Prey, stepPack } from "./pack";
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

test("a wounded deer runs off and bleeds out where it stops, leaving its body", () => {
	const [deer] = deerHerd({ x: 0, y: 0 }, 1, 1) as [Dog];
	deer.health = 20;
	const events = run([deer], [member(0, 6)], 120);
	expect(deer.state).toBe("dead");
	expect(Math.hypot(deer.x, deer.y)).toBeGreaterThan(20);
	expect(events.filter(({ type }) => type === "bled")).toHaveLength(1);
});
