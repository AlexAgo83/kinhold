import { expect, test } from "vitest";
import { startingProfile } from "./field-character";
import { mindState, type Nerve, stepNerve, woundShake } from "./morale";
import { type Dog, ditchdogs, type Prey, stepPack } from "./pack";
import { seededRandom } from "./random";

test("morale reads as steady, calm, shaken or breaking", () => {
	expect([100, 70, 69, 40, 39, 15, 14, 0].map(mindState)).toEqual([
		"steady",
		"steady",
		"calm",
		"calm",
		"shaken",
		"shaken",
		"breaking",
		"breaking",
	]);
	expect([woundShake(3), woundShake(14), woundShake(15)]).toEqual([
		-4, -4, -10,
	]);
});

test("under the breaking line a member wavers two seconds, breaks and flees, then rallies to their stance", () => {
	const nerve: Nerve = {};
	expect(stepNerve(nerve, 10, "attack", 5)).toEqual({ stance: "attack" });
	expect(stepNerve(nerve, 10, "attack", 6.9)).toEqual({ stance: "attack" });
	expect(stepNerve(nerve, 10, "attack", 7)).toEqual({
		stance: "flee",
		event: "broke",
	});
	// Fleeing and still shaken, they keep running.
	expect(stepNerve(nerve, 30, "flee", 9)).toEqual({ stance: "flee" });
	expect(stepNerve(nerve, 40, "flee", 10)).toEqual({
		stance: "attack",
		event: "rallied",
	});
	// Back above the line before the two seconds are out, the wavering stops: no break.
	const steadied: Nerve = {};
	stepNerve(steadied, 10, "hold", 0);
	stepNerve(steadied, 20, "hold", 1);
	expect(stepNerve(steadied, 10, "hold", 2.5)).toEqual({ stance: "hold" });
	expect(stepNerve(steadied, 10, "hold", 4.5)).toEqual({
		stance: "flee",
		event: "broke",
	});
});

/** Blows a lone member at `morale` strikes in ten seconds against a dog that will not fall. */
function blows(morale: number) {
	const profile = startingProfile(10, "thistlewake", "scout");
	profile.needs.morale = morale;
	const member: Prey = {
		x: 0,
		y: 0,
		profile,
		weapon: "sword",
		stance: "attack",
		down: false,
	};
	const dog: Dog = {
		...(ditchdogs({ x: 0, y: 1 }, 1)[0] as Dog),
		health: 10_000,
		maxHealth: 10_000,
		state: "bite",
		prey: 0,
		// It stands there: no bites to wound or shake the member.
		next: Number.POSITIVE_INFINITY,
	};
	const random = seededRandom(7);
	const next = [0];
	let count = 0;
	for (let clock = 0.1; clock <= 10; clock += 0.1)
		for (const event of stepPack([dog], [member], clock, 0.1, random, 12, next))
			if (event.type === "strike") count++;
	return count;
}

test("a steady member strikes more often than a calm one, and a shaken one hesitates between blows", () => {
	const [steady, calm, shaken] = [80, 50, 25].map(blows) as [
		number,
		number,
		number,
	];
	expect(steady).toBeGreaterThan(calm);
	expect(calm).toBeGreaterThan(shaken);
	expect(blows(25)).toBe(shaken);
});
