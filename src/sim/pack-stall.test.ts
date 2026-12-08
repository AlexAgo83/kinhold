import { expect, test } from "vitest";
import { startingProfile } from "./field-character";
import {
	bandits,
	type Dog,
	ditchdogs,
	type Prey,
	stepPack,
	strikeHeading,
} from "./pack";
import { noteStalls } from "./pack-stall";
import type { MapPoint } from "./point";
import { seededRandom } from "./random";

const member = (
	x: number,
	y: number,
	stance: Prey["stance"] = "attack",
): Prey => ({
	x,
	y,
	profile: startingProfile(10, "thistlewake", "scout"),
	weapon: "knife",
	stance,
	down: false,
});
const turn = (a: number, b: number) =>
	Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test("a hunter held on the spot tries other places, then stands and waits instead of running in place", () => {
	const [dog] = bandits({ x: 0, y: 0 }, 1, 1) as [Dog];
	dog.state = "chase";
	const still = [{ x: 0, y: 0 }];
	const pace = () => 4.2;
	for (let second = 0; second < 2; second++)
		for (let quarter = 0; quarter < 4; quarter++)
			noteStalls([dog], still, 0.25, second, pace);
	expect(dog.state).toBe("chase");
	expect(dog.detour).toBe(2);
	for (let quarter = 0; quarter < 4; quarter++)
		noteStalls([dog], still, 0.25, 3, pace);
	expect(dog.state).toBe("lurk");
	expect(dog.rest).toBe(5.5);
	// One that runs freely starts over.
	const free = { ...dog, state: "chase" as const, stall: 0.9, x: 0.4 };
	noteStalls([free], still, 0.1, 3, pace);
	expect(free.stall).toBeUndefined();
});

test("a raider whose place by its prey is taken by another member goes round and strikes, never running on the spot", () => {
	// Our member at the origin; another stands on the spot the raider makes for, between them.
	const company = [member(0, 0), member(0, 1.62, "flee")];
	const [raider] = bandits({ x: 0, y: 6 }, 1, 1) as [Dog];
	raider.prey = 0;
	raider.heading = Math.PI;
	const random = seededRandom(3);
	let clock = 0;
	let inPlace = 0;
	let longest = 0;
	let struck = false;
	while (clock < 12 && !struck) {
		const from = { x: raider.x, y: raider.y };
		clock += 0.1;
		stepPack([raider], company, clock, 0.1, random, 20, [0, 0]);
		const moved = Math.hypot(raider.x - from.x, raider.y - from.y);
		inPlace = raider.state === "chase" && moved < 0.1 ? inPlace + 0.1 : 0;
		longest = Math.max(longest, inPlace);
		struck = raider.state === "bite";
	}
	expect(struck).toBe(true);
	expect(longest).toBeLessThanOrEqual(3.05);
	// It strikes facing the member it hunts.
	expect(turn(raider.heading, Math.atan2(-raider.x, -raider.y))).toBeLessThan(
		1e-9,
	);
});

test("every attacker faces the one it strikes, whichever side it stands", () => {
	const kinds = [
		(at: MapPoint) => ditchdogs(at, 1),
		(at: MapPoint) => bandits(at, 1, 1),
	];
	for (const make of kinds)
		for (const bearing of [0, 1.6, Math.PI, -2.2]) {
			const [hostile] = make({
				x: Math.sin(bearing) * 1.2,
				y: Math.cos(bearing) * 1.2,
			}) as [Dog];
			hostile.heading = bearing; // facing away from the member
			stepPack([hostile], [member(0, 0)], 1, 0.1, seededRandom(1), 20, [0]);
			expect(hostile.state).toBe("bite");
			expect(turn(hostile.heading, bearing + Math.PI)).toBeLessThan(0.3);
			// The member turns to it as well.
			const back = strikeHeading([hostile], { x: 0, y: 0 }) as number;
			expect(turn(back, Math.atan2(hostile.x, hostile.y))).toBeLessThan(1e-9);
		}
	const [far] = bandits({ x: 0, y: 5 }, 1, 1) as [Dog];
	expect(strikeHeading([far], { x: 0, y: 0 })).toBeUndefined();
	expect(
		strikeHeading([{ ...far, y: 1, state: "dead" }], { x: 0, y: 0 }),
	).toBeUndefined();
});
