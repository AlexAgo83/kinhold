import { expect, test } from "vitest";
import { bodyParts, startingProfile } from "./field-character";
import { type Dog, ditchdogs, type Prey, stepPack } from "./pack";
import { separate, spacing } from "./pack-spacing";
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

/** Three dogs that all come from one spot onto one member. */
function crowd(seed: number, steps: number) {
	const dogs = ditchdogs({ x: 8, y: 0 }, 3).map((dog) => ({
		...dog,
		x: 8,
		y: 0,
	}));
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

test("three dogs on one member end spread around them, none in another or in the member", () => {
	const { dogs, member } = crowd(5, 60);
	for (const [index, dog] of dogs.entries()) {
		expect(dog.state).toBe("bite");
		expect(apart(dog, member)).toBeGreaterThanOrEqual(spacing - 1e-3);
		for (const other of dogs.slice(index + 1))
			expect(apart(dog, other)).toBeGreaterThanOrEqual(spacing - 1e-3);
	}
});

test("the same seed lays the crowd out the same way", () => {
	expect(crowd(9, 40).trail).toEqual(crowd(9, 40).trail);
});

test("once spread, the crowd holds still instead of rocking back and forth", () => {
	const { trail } = crowd(5, 80);
	const settled = trail.slice(-20);
	for (const frame of settled.slice(1))
		for (const [index, dog] of frame.entries())
			expect(apart(dog, settled[0]?.[index] ?? dog)).toBeLessThan(1e-6);
});

test("a push onto ground that cannot be walked is dropped, and the fleeing are left alone", () => {
	const [a, b, c] = ditchdogs({ x: 0, y: 0 }, 3) as [Dog, Dog, Dog];
	for (const dog of [a, b, c]) Object.assign(dog, { x: 0, y: 0 });
	c.state = "flee";
	separate([a, b, c], [], 1, (x) => x <= 0);
	// The dog pushed toward positive x stays put; the other moves; the fleeing one is not touched.
	const moved = [a, b].filter(({ x, y }) => x !== 0 || y !== 0);
	expect(moved).toHaveLength(1);
	expect(moved[0]?.x).toBeLessThan(0);
	expect(c).toMatchObject({ x: 0, y: 0 });
});
