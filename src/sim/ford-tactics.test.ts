import { expect, test } from "vitest";
import { COMBAT_TICK_MICROSECONDS, createCombat } from "./combat.ts";
import type { CombatSetup } from "./combat-types.ts";

const setup: CombatSetup = {
	width: 50,
	height: 50,
	rise: [],
	groups: {
		company: { stance: "hold", formation: "line" },
		raiders: { stance: "hold", formation: "line" },
	},
	fighters: [
		{
			id: 1,
			side: "company",
			leader: true,
			weapon: "spear",
			x: 8,
			y: 8,
			skill: 25,
			resolve: 80,
		},
		{
			id: 2,
			side: "company",
			weapon: "hatchet",
			x: 8,
			y: 9,
			skill: 25,
			resolve: 80,
		},
		{
			id: 3,
			side: "raiders",
			weapon: "hatchet",
			x: 40,
			y: 40,
			skill: 25,
			resolve: 80,
		},
	],
};

test("commits one queued order for each selected ally on the first full tick", () => {
	const combat = createCombat(setup, 42);
	const initial = combat.snapshot();
	combat.queue([1, 2, 3], { kind: "move", point: { x: 11, y: 11 } });
	combat.queue([2], { kind: "guard", point: { x: 8, y: 9 } });
	expect(combat.queued().map(([id, { kind }]) => [id, kind])).toEqual([
		[1, "move"],
		[2, "guard"],
	]);
	combat.advance(COMBAT_TICK_MICROSECONDS - 1);
	expect(combat.snapshot()).toEqual(initial);
	combat.advance(1);
	expect(combat.queued()).toHaveLength(0);
	combat.advance(12 * COMBAT_TICK_MICROSECONDS);
	expect(combat.snapshot().fighters).toMatchObject([
		{ x: 11, y: 10 },
		{ x: 8, y: 9 },
		{},
	]);
});

test("steers the controlled character and can give a direct attack", () => {
	const encounter = {
		...setup,
		fighters: setup.fighters.map((fighter) =>
			fighter.side === "raiders" ? { ...fighter, x: 11, y: 8 } : fighter,
		),
	};
	const combat = createCombat(encounter, 42);
	combat.control(1, { x: 1, y: 0 });
	combat.advance(COMBAT_TICK_MICROSECONDS);
	expect(combat.snapshot().fighters[0]).toMatchObject({ x: 9, y: 8 });
	combat.control(1);
	combat.queue([1], { kind: "attack", point: { x: 11, y: 8 }, target: 3 });
	combat.advance(COMBAT_TICK_MICROSECONDS);
	expect(combat.snapshot().fighters[0]).toMatchObject({
		phase: "windUp",
		target: 3,
	});
});
