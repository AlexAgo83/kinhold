import { expect, test } from "vitest";
import { startingProfile } from "../sim/field-character";
import { fieldOrders, gaitPace } from "../sim/field-orders";
import { REAL_PER_SIMULATION } from "../sim/game-clock";
import { type Dog, ditchdogs, type Prey, stepPack } from "../sim/pack";
import { seededRandom } from "../sim/random";
import { memberAim, memberGoals } from "./region-pack-goals";

/**
 * Plays a fight a tenth of a second at a time, as the session does: the pack steps, then each member is
 * steered at its target's coming place and walks there on its own orders, at a run.
 */
function fight(dogs: Dog[], seconds: number) {
	const pace = gaitPace.run * REAL_PER_SIMULATION;
	const orders = fieldOrders();
	orders.setGait("run");
	const member: Prey = {
		x: 0,
		y: 0,
		profile: startingProfile(10, "thistlewake", "scout"),
		weapon: "knife",
		stance: "attack",
		down: false,
		pace,
	};
	const random = seededRandom(3);
	const next = [0];
	const aim = memberAim();
	for (let clock = 0.1; clock < seconds; clock += 0.1) {
		aim.clock = clock;
		stepPack(dogs, [member], clock, 0.1, random, 20, next);
		const [goal] = memberGoals(
			dogs,
			[member],
			["attack"],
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
	}
}

test("an attacker runs down a lamed fleer 14 m ahead, past where it once gave up, and kills it", () => {
	const dog: Dog = {
		...(ditchdogs({ x: 0, y: 14 }, 1)[0] as Dog),
		state: "flee",
		health: 20,
		legs: 22.5,
	};
	fight([dog], 40);
	expect(dog.state).toBe("dead");
});
