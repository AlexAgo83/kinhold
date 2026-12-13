import { expect, test } from "vitest";
import { startingProfile } from "./field-character";
import { type Dog, ditchdogs, type Prey, stepPack } from "./pack";
import { seededRandom } from "./random";
import { holdToSwim, swimFatiguePerHour, swimSpeed, swims } from "./swim";

const member = (x: number, y: number): Prey => ({
	x,
	y,
	profile: startingProfile(10, "thistlewake", "scout"),
	weapon: "knife",
	stance: "attack",
	down: false,
});
/** A river 2 m deep between x = 10 and x = 20; dry ground elsewhere. */
const river = (x: number) => (x > 10 && x < 20 ? 2 : 0);

test("water deeper than the waist is swum, slower than any run, and a swimmer covers no more than that", () => {
	expect(swims(0.6)).toBe(false);
	expect(swims(1.5)).toBe(true);
	expect(swimSpeed({ kind: "bandit" })).toBeLessThan(swimSpeed({}));
	expect(swimSpeed({})).toBeLessThan(swimSpeed({ kind: "deer" }));
	const body = { x: 3, y: 4 };
	holdToSwim(body, { x: 0, y: 0 }, 1, 2);
	expect(body.x).toBeCloseTo(1.2, 9);
	expect(body.y).toBeCloseTo(1.6, 9);
	const short = { x: 0.3, y: 0 };
	holdToSwim(short, { x: 0, y: 0 }, 1, 2);
	expect(short).toEqual({ x: 0.3, y: 0 });
});

test("swimming tires, the more for what is carried: ten an hour unladen, thirty at a full load, never past forty", () => {
	expect(swimFatiguePerHour(0, 30_000)).toBe(10);
	expect(swimFatiguePerHour(30_000, 30_000)).toBe(30);
	expect(swimFatiguePerHour(90_000, 30_000)).toBe(40);
	expect(swimFatiguePerHour(9_000, 30_000)).toBeLessThan(
		swimFatiguePerHour(18_000, 30_000),
	);
});

test("a wolf runs down a member across a river at its swimming speed in the water and its run on land", () => {
	const [dog] = ditchdogs({ x: 6, y: 0 }, 1) as [Dog];
	const company = [member(26, 0)];
	const random = seededRandom(4);
	const speeds = { water: 0, land: 0 };
	let clock = 0;
	for (let step = 0; step < 300 && dog.x < 23; step++) {
		const from = dog.x;
		clock += 0.1;
		stepPack(
			[dog],
			company,
			clock,
			0.1,
			random,
			12,
			[0],
			undefined,
			0,
			undefined,
			(x) => river(x),
		);
		const speed = Math.abs(dog.x - from) / 0.1;
		if (river(from)) speeds.water = Math.max(speeds.water, speed);
		else speeds.land = Math.max(speeds.land, speed);
	}
	expect(dog.x).toBeGreaterThan(20);
	expect(speeds.water).toBeLessThanOrEqual(swimSpeed(dog) + 1e-9);
	expect(speeds.land).toBeGreaterThan(4);
});

test("nobody bites or strikes in deep water: a wolf by a swimming member treads water and waits", () => {
	const fight = (depth: number) => {
		const [dog] = ditchdogs({ x: 15.6, y: 0 }, 1) as [Dog];
		const company = [member(15, 0)];
		const random = seededRandom(2);
		const kinds = new Set<string>();
		for (let step = 1; step <= 60; step++)
			for (const event of stepPack(
				[dog],
				company,
				step * 0.1,
				0.1,
				random,
				12,
				[0],
				undefined,
				0,
				undefined,
				() => depth,
			))
				kinds.add(event.type);
		return { kinds, state: dog.state };
	};
	const dry = fight(0);
	expect([...dry.kinds]).toEqual(expect.arrayContaining(["bite", "strike"]));
	const deep = fight(2);
	expect(deep.kinds.has("bite")).toBe(false);
	expect(deep.kinds.has("strike")).toBe(false);
	expect(deep.state).toBe("lurk");
});
