import { expect, test } from "vitest";
import { startingProfile } from "./field-character";
import { type Dog, ditchdogs, type Prey, packActive, stepPack } from "./pack";
import { seededRandom } from "./random";

const company = (): Prey[] =>
	(["sword", "knife", "knife"] as const).map((weapon, index) => ({
		x: index * 1.5,
		y: 0,
		profile: startingProfile(10, "thistlewake", "scout"),
		weapon,
		stance: "attack",
		down: false,
	}));

function run(seed: number, members: Prey[], dogs: Dog[]) {
	const random = seededRandom(seed);
	const next = members.map(() => 0);
	const kinds = new Set<string>();
	let clock = 0;
	while (clock < 180 && packActive(dogs) && members.some((m) => !m.down)) {
		clock += 0.1;
		for (const event of stepPack(dogs, members, clock, 0.1, random, 20, next))
			kinds.add(event.type);
	}
	return { clock, kinds, dogs, members };
}

test("a pack that sees the company runs it down, bites, and is beaten or flees", () => {
	const results = Array.from({ length: 10 }, (_, index) =>
		run(index + 1, company(), ditchdogs({ x: 18, y: 6 })),
	);
	for (const { kinds, members } of results) {
		expect([...kinds]).toEqual(expect.arrayContaining(["bite", "strike"]));
		expect(members.some(({ profile }) => profile.wounds.length > 1)).toBe(true);
	}
	expect(
		results.filter(({ dogs }) => !packActive(dogs)).length,
	).toBeGreaterThanOrEqual(7);
});

test("a pack far from the company stays where it lurks", () => {
	const dogs = ditchdogs({ x: 200, y: 200 });
	const { kinds } = run(1, company(), dogs);
	expect(kinds.size).toBe(0);
	expect(dogs.every(({ state }) => state === "lurk")).toBe(true);
});

test("members who flee are bitten but do not strike back", () => {
	const members = company().map((m) => ({ ...m, stance: "flee" as const }));
	const { kinds } = run(2, members, ditchdogs({ x: 6, y: 3 }));
	expect(kinds.has("bite")).toBe(true);
	expect(kinds.has("strike")).toBe(false);
});
