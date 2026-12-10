import { expect, test } from "vitest";
import type { Stance } from "../sim/combat";
import { startingProfile } from "../sim/field-character";
import { fieldOrders, gaitPace } from "../sim/field-orders";
import { REAL_PER_SIMULATION } from "../sim/game-clock";
import { type Dog, ditchdogs, type Prey, stepPack } from "../sim/pack";
import { gap } from "../sim/pack-rules";
import type { MapPoint } from "../sim/point";
import { seededRandom } from "../sim/random";
import { memberAim, memberGoals, settlePosts } from "./region-pack-goals";

/**
 * Plays a fight a tenth of a second at a time as the session does, for one member under an order: the pack
 * steps, the member is steered and walks on its own orders, and a member falling back holds once there.
 */
function fight(
	dogs: Dog[],
	stance: Stance,
	post: MapPoint,
	fallBack: boolean,
	seconds: number,
) {
	const pace = gaitPace.run * REAL_PER_SIMULATION;
	const orders = fieldOrders();
	orders.setGait("run");
	const member: Prey = {
		x: 0,
		y: 0,
		profile: startingProfile(10, "thistlewake", "scout"),
		weapon: "sword",
		stance,
		down: false,
		pace,
	};
	const stances = [stance];
	const aim = memberAim();
	aim.posts.set(0, { at: post, fallBack });
	const random = seededRandom(5);
	const next = [0];
	const track: { at: MapPoint; stance: Stance }[] = [];
	for (let clock = 0.1; clock < seconds; clock += 0.1) {
		aim.clock = clock;
		member.stance = stances[0] as Stance;
		stepPack(dogs, [member], clock, 0.1, random, 20, next);
		const [goal] = memberGoals(
			dogs,
			[member],
			stances,
			() => false,
			() => pace,
			aim,
		);
		if (goal) orders.add(goal, "move", false);
		Object.assign(
			member,
			orders.advance(
				100,
				member,
				() => true,
				() => {},
			).point,
		);
		settlePosts(aim, [member], stances);
		track.push({
			at: { x: member.x, y: member.y },
			stance: stances[0] as Stance,
		});
	}
	return { track, aim, member };
}

test("a member told to hold a post walks back to it in a fight, and stands there", () => {
	// Pushed 4 m off its post with a ditchdog closing in: it goes back rather than out to meet it.
	const { track } = fight(
		ditchdogs({ x: 0, y: 12 }, 1),
		"hold",
		{ x: -4, y: 0 },
		false,
		6,
	);
	const end = track.at(-1);
	expect(end?.stance).toBe("hold");
	expect(gap(end?.at as MapPoint, { x: -4, y: 0 })).toBeLessThanOrEqual(0.5);
	// Once there it stays: never more than the reach of a post away for the last two seconds.
	for (const { at } of track.slice(-20))
		expect(gap(at, { x: -4, y: 0 })).toBeLessThanOrEqual(0.6);
});

test("a member told to fall back runs for the point past a hostile, then holds it", () => {
	// The dog stands between the member and the point: fleeing would run the other way, falling back goes through.
	const point = { x: 0, y: 10 };
	const { track, aim } = fight(
		ditchdogs({ x: 1.5, y: 4 }, 1),
		"flee",
		point,
		true,
		10,
	);
	const reached = track.findIndex(({ at }) => gap(at, point) <= 0.5);
	expect(reached).toBeGreaterThan(0);
	expect(track[reached - 1]?.stance).toBe("flee");
	expect(track.at(-1)?.stance).toBe("hold");
	expect(aim.posts.get(0)).toEqual({ at: point, fallBack: false });
});

test("the same orders give the same fight", () => {
	const run = () =>
		fight(ditchdogs({ x: 0, y: 12 }, 1), "hold", { x: -4, y: 0 }, false, 4)
			.track;
	expect(run()).toEqual(run());
});
