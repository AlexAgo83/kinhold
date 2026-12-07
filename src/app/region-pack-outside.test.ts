import { expect, test } from "vitest";
import { overlap } from "../sim/bodies";
import { bandits, ditchdogs } from "../sim/pack";
import { outside } from "./region-pack-support";

const wolf = {
	...(ditchdogs({ x: 0, y: 0 }, 1)[0] as ReturnType<typeof ditchdogs>[number]),
	heading: 0,
};
const raider = bandits({ x: 0, y: 0 }, 1, 1)[0] as ReturnType<
	typeof bandits
>[number];

test("a member stops just clear of a wolf's head, flank or haunches, and of a raider", () => {
	for (const [dog, from] of [
		[wolf, { x: 0, y: 5 }],
		[wolf, { x: 5, y: 0 }],
		[wolf, { x: 0, y: -5 }],
		[raider, { x: 3, y: 4 }],
	] as const) {
		const stop = outside(dog, from);
		const gap = Math.hypot(stop.x - dog.x, stop.y - dog.y);
		const member = { ...stop, heading: 0, wolf: false };
		const body = { ...dog, wolf: dog.kind !== "bandit" };
		expect(overlap(member, body, 0).depth).toBe(0);
		// Close enough to strike: a hand's width off the body.
		const nearer = {
			...member,
			x: dog.x + ((stop.x - dog.x) * (gap - 0.12)) / gap,
			y: dog.y + ((stop.y - dog.y) * (gap - 0.12)) / gap,
		};
		expect(overlap(nearer, body, 0).depth).toBeGreaterThan(0);
	}
	// In front of the wolf the stop is past its snout, 1.13 m ahead of its centre.
	expect(outside(wolf, { x: 0, y: 5 }).y).toBeGreaterThan(1.5);
});

test("a member inside a hostile's body steps back out of it", () => {
	const stop = outside(wolf, { x: 0, y: 0.5 });
	expect(
		overlap({ ...stop, heading: 0, wolf: false }, { ...wolf, wolf: true }, 0)
			.depth,
	).toBe(0);
});
