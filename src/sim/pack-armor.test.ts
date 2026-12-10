import { expect, test } from "vitest";
import { strikeDamage } from "./combat";
import { bodyParts, startingProfile } from "./field-character";
import { ditchdogs, type PackEvent, type Prey, stepPack } from "./pack";
import { seededRandom } from "./random";

const everywhere = (points: number) =>
	Object.fromEntries(bodyParts.map((part) => [part, points]));

/** One ditchdog biting a member who does not fight back, for twenty seconds. */
function bitten(armor?: Prey["armor"]) {
	const member: Prey = {
		x: 0,
		y: 0,
		profile: startingProfile(10, "thistlewake", "scout"),
		weapon: "fists",
		stance: "flee",
		down: false,
		armor,
	};
	const before = structuredClone(member.profile.wounds);
	const dogs = ditchdogs({ x: 1, y: 0 }, 1);
	const random = seededRandom(3);
	const bites: Extract<PackEvent, { type: "bite" }>[] = [];
	for (let clock = 0.1; clock < 20; clock += 0.1)
		for (const event of stepPack(dogs, [member], clock, 0.1, random, 20, [0]))
			if (event.type === "bite" && event.hit) bites.push(event);
	return { bites, member, before };
}

test("worn protection takes its points off every bite on the part it covers", () => {
	const { bites } = bitten(everywhere(4));
	expect(bites.length).toBeGreaterThan(2);
	for (const bite of bites)
		expect(bite.lost).toBe(strikeDamage("bite", 10) - 4);
});

test("a blow the gear stops whole leaves no wound and says so", () => {
	const { bites, member, before } = bitten(everywhere(10));
	expect(bites.length).toBeGreaterThan(2);
	for (const bite of bites)
		expect(bite).toMatchObject({ lost: 0, absorbed: true });
	expect(member.profile.wounds).toEqual(before);
});

test("armor draws no randomness: the same bites land on the same parts", () => {
	const parts = (armor?: Prey["armor"]) =>
		bitten(armor).bites.map(({ part }) => part);
	expect(parts({ head: 6 })).toEqual(parts());
});
