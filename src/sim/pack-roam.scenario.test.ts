import { expect, test } from "vitest";
import { startingProfile } from "./field-character";
import type { Gait } from "./field-orders";
import { type Dog, type Prey, stepPack } from "./pack";
import { retireRoamers, spawnRoamers } from "./pack-roamers";
import { seededRandom } from "./random";

/**
 * A company walks a long straight road through a wild world for a game day's worth of minutes: bands come and
 * go around it, and the first that crosses its way attacks. The same seed always plays the same day.
 */
function journey(seed: number, gait: Gait) {
	const company: Prey[] = [0, 1.6].map((dx) => ({
		x: dx,
		y: 0,
		profile: startingProfile(10, "thistlewake", "scout"),
		weapon: "knife",
		stance: "attack",
		down: false,
		gait,
	}));
	const dogs: Dog[] = [];
	const done = new Set<string>();
	const memberNext = [0, 0];
	const pace = gait === "sneak" ? 0.7 : 1.4;
	let attacked: number | undefined;
	let most = 0;
	for (let step = 1; step <= 6000 && attacked === undefined; step++) {
		const clock = step * 0.1;
		for (const member of company) member.y += pace * 0.1;
		if (step % 10 === 1) {
			spawnRoamers(dogs, company, seed, 3, done);
			retireRoamers(dogs, company);
		}
		most = Math.max(most, dogs.length);
		stepPack(dogs, company, clock, 0.1, seededRandom(step), 12, memberNext);
		if (dogs.some((dog) => dog.state === "bite" && dog.prey !== undefined))
			attacked = clock;
	}
	return { attacked, dogs, most };
}

test("a wandering band crosses a walking company and attacks it, the same way for the same seed", () => {
	const first = journey(21, "walk");
	expect(first.attacked).toBeDefined();
	expect(journey(21, "walk").attacked).toBe(first.attacked);
	// Gone wanderers give their places to new ones: the list stays small on a long road.
	expect(first.most).toBeLessThanOrEqual(12);
});
