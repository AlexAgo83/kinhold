import { expect, test } from "vitest";
import { type Body, overlap } from "./bodies";
import { bodyParts, startingProfile } from "./field-character";
import { bandits, type Dog, ditchdogs, type Prey, stepPack } from "./pack";
import { separate } from "./pack-spacing";
import { seededRandom } from "./random";

/** One member who takes no swing, so the dogs keep on them for the whole run. */
const lone = (): Prey => ({
	x: 0,
	y: 0,
	profile: startingProfile(10, "thistlewake", "scout"),
	weapon: "fists",
	stance: "flee",
	down: false,
	armor: Object.fromEntries(bodyParts.map((part) => [part, 99])),
});

/** Wolves alone, or three wolves and two raiders, coming on one member from around a ring. */
function crowd(seed: number, steps: number, raiders = true) {
	const hostiles = [
		...ditchdogs({ x: 0, y: 0 }, 3),
		...(raiders ? bandits({ x: 0, y: 0 }, 1, 2) : []),
	];
	const dogs = hostiles.map((dog, index) => {
		const turn = (index / hostiles.length) * Math.PI * 2;
		return { ...dog, x: Math.sin(turn) * 8, y: Math.cos(turn) * 8 };
	});
	const member = lone();
	const random = seededRandom(seed);
	const trail: { x: number; y: number }[][] = [];
	for (let step = 1; step <= steps; step++) {
		stepPack(dogs, [member], step * 0.1, 0.1, random, 20, [0]);
		trail.push(dogs.map(({ x, y }) => ({ x, y })));
	}
	return { dogs, member, trail };
}

const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
	Math.hypot(a.x - b.x, a.y - b.y);

const body = (dog: Dog): Body => ({ ...dog, wolf: dog.kind !== "bandit" });

/** No standing body sinks into another or into the member, beyond a graze while the last push settles. */
function apartAll(dogs: Dog[], member: Prey) {
	const standing = dogs.filter(
		({ state }) => state === "bite" || state === "chase" || state === "lurk",
	);
	const target: Body = { ...member, heading: 0, wolf: false };
	for (const [index, dog] of standing.entries()) {
		expect(overlap(body(dog), target, 0).depth).toBeLessThan(0.03);
		for (const other of standing.slice(index + 1))
			expect(overlap(body(dog), body(other), 0).depth).toBeLessThan(0.03);
	}
	return standing;
}

test("three wolves on one member: outnumbering, two bite and the third circles the ring outside reach, no body in another", () => {
	const { dogs, member } = crowd(5, 60, false);
	expect(apartAll(dogs, member)).toHaveLength(3);
	expect(dogs.filter((dog) => dog.state === "bite")).toHaveLength(2);
	const waiting = dogs.filter((dog) => dog.prey === undefined);
	expect(waiting).toHaveLength(1);
	for (const dog of waiting) {
		expect(dog.circling).toBe(true);
		expect(dog.waitSince).toBeDefined();
		expect(apart(dog, member)).toBeGreaterThan(2.1 + 2.3);
	}
});

test("three wolves and two raiders on one member, fighting it and each other, never stand in one another", () => {
	const { dogs, member } = crowd(5, 80);
	expect(apartAll(dogs, member).length).toBeGreaterThanOrEqual(3);
});

test("the same seed lays the crowd out the same way", () => {
	expect(crowd(9, 40).trail).toEqual(crowd(9, 40).trail);
});

test("once in place, the bodies hold still instead of rocking back and forth", () => {
	for (const raiders of [false, true]) {
		const { dogs, trail } = crowd(5, 80, raiders);
		const settled = trail.slice(-10);
		for (const frame of settled.slice(1))
			for (const [index, dog] of frame.entries())
				if (dogs[index]?.state === "bite")
					expect(apart(dog, settled[0]?.[index] ?? dog)).toBeLessThan(1e-6);
	}
});

test("a push onto ground that cannot be walked slides along it, or is dropped, and the fleeing are left alone", () => {
	const [a, b, c] = ditchdogs({ x: 0, y: 0 }, 3) as [Dog, Dog, Dog];
	for (const dog of [a, b, c]) Object.assign(dog, { x: 0, y: 0 });
	c.state = "flee";
	separate([a, b, c], [], 1, (x) => x <= 0);
	// The dog pushed toward positive x slides along the edge instead; the other moves away; the fleeing one is not touched.
	const [edge, free] = a.x > b.x ? [a, b] : [b, a];
	expect(edge.x).toBe(0);
	expect(edge.y).not.toBe(0);
	expect(free.x).toBeLessThan(0);
	expect(c).toMatchObject({ x: 0, y: 0 });
	// Walled in on every side, it stays where it is.
	const [d, e] = ditchdogs({ x: 0, y: 0 }, 2) as [Dog, Dog];
	for (const dog of [d, e]) Object.assign(dog, { x: 0, y: 0 });
	separate([d, e], [], 1, () => false);
	expect([d, e]).toMatchObject([
		{ x: 0, y: 0 },
		{ x: 0, y: 0 },
	]);
});
