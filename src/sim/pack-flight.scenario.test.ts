import { expect, test } from "vitest";
import { startingProfile } from "./field-character";
import { type Dog, ditchdogs, type Prey, stepPack } from "./pack";
import { seededRandom } from "./random";

const member = (pace?: number): Prey => ({
	x: 0,
	y: 0,
	profile: startingProfile(10, "thistlewake", "scout"),
	weapon: "knife",
	stance: "attack",
	down: false,
	pace,
});

/** A wolf already running from a member 3 m behind it, its legs hurt by `legs` points. */
const fleer = (legs: number): Dog => ({
	...(ditchdogs({ x: 0, y: 3 }, 1)[0] as Dog),
	state: "flee",
	health: 20,
	legs,
});

/** Runs the chase for up to a minute: the member makes for the wolf at their own pace, as the session walks them. */
function chase(dog: Dog, runner: Prey) {
	const random = seededRandom(7);
	const next = [0];
	const seen = new Set<string>();
	let caught = false;
	for (let clock = 0.1; clock < 60; clock += 0.1) {
		const length = Math.hypot(dog.x - runner.x, dog.y - runner.y);
		const step = Math.min(Math.max(0, length - 1), (runner.pace ?? 4.2) * 0.1);
		runner.x += ((dog.x - runner.x) / length) * step;
		runner.y += ((dog.y - runner.y) / length) * step;
		for (const event of stepPack([dog], [runner], clock, 0.1, random, 20, next))
			seen.add(event.type);
		caught ||= dog.caught === true;
		if (dog.state === "dead" || dog.state === "gone") break;
	}
	return { caught, seen };
}

test("a wolf lamed in the legs is caught by a faster attacker, turns on them and falls", () => {
	const dog = fleer(22.5);
	const { caught, seen } = chase(dog, member(4.2));
	expect(caught).toBe(true);
	expect(seen.has("bite")).toBe(true);
	expect(dog.state).toBe("dead");
});

test("a wolf on sound legs outruns a walking member and goes away", () => {
	const dog = fleer(0);
	const { caught } = chase(dog, member(4.2));
	expect(caught).toBe(false);
	expect(dog.state).toBe("gone");
});

test("a member who cannot chase never holds a fleer, even one that hobbles", () => {
	const dog = fleer(22.5);
	// Right behind it, in reach, but too hurt or laden to run.
	const { caught } = chase(dog, { ...member(0), y: 1.8 });
	expect(caught).toBe(false);
});

test("a caught fleer runs on the moment the member holding it falls", () => {
	const dog = fleer(22.5);
	const runner = { ...member(4.2), y: 1.8 };
	stepPack([dog], [runner], 0.1, 0.1, seededRandom(3), 20, [0]);
	expect(dog.caught).toBe(true);
	runner.down = true;
	stepPack([dog], [runner], 0.2, 0.1, seededRandom(3), 20, [0]);
	expect(dog.caught).toBe(false);
	expect(dog.state).toBe("flee");
});
