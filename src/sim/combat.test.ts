import { expect, test } from "vitest";
import { createCombat } from "./combat.ts";
import { damageAmount, injury, weaponRule } from "./combat-rules.ts";
import type { CombatSetup, Fighter } from "./combat-types.ts";

const fighter: Fighter = {
	id: 1,
	side: "company",
	x: 0,
	y: 0,
	weapon: "hatchet",
	skill: 20,
	resolve: 80,
	facing: { x: 1, y: 0 },
	phase: "idle",
	until: 0,
	target: undefined,
	wounds: {
		head: 0,
		torso: 0,
		weaponArm: 0,
		offArm: 0,
		leftLeg: 0,
		rightLeg: 0,
	},
	bleeding: 0,
	ammunition: 0,
	disarmed: false,
	morale: "steady",
};

test("applies limb armour to the matching damage while the cudgel halves cut armour", () => {
	const target: Fighter = {
		...fighter,
		armour: { torso: { damage: "cut", reduction: 16 } },
	};
	const hatchet = weaponRule(fighter);
	const spear = weaponRule({ ...fighter, weapon: "spear" });
	const cudgel = weaponRule({ ...fighter, weapon: "cudgel" });
	expect([hatchet.damage, spear.damage, cudgel.damage]).toEqual([
		"cut",
		"pierce",
		"blunt",
	]);
	expect(damageAmount(hatchet, target, "head", "hold", "hit")).toBe(34);
	expect(damageAmount(hatchet, target, "torso", "hold", "hit")).toBe(18);
	expect(damageAmount(spear, target, "torso", "hold", "hit")).toBe(30);
	expect(damageAmount(cudgel, target, "torso", "hold", "hit")).toBe(29);
	expect([17, 18, 47, 48, 94, 95].map(injury)).toEqual([
		"sound",
		"bruised",
		"bruised",
		"broken",
		"broken",
		"destroyed",
	]);
});

test("a routed fighter yields if cornered and flees if a path is open", () => {
	function encounter(width: number): CombatSetup {
		return {
			width,
			height: 1,
			fighters: [
				fighter,
				{ ...fighter, id: 2, side: "raiders", x: 1, resolve: 10 },
			],
			groups: {
				company: { stance: "hold", formation: "line" },
				raiders: { stance: "hold", formation: "line" },
			},
			rise: [],
		};
	}
	const trapped = createCombat(encounter(2), 42);
	expect(trapped.advance(3_000_000)).toContainEqual({
		type: "resolve",
		target: 2,
		tick: 1,
		morale: "yield",
		cause: "trapped",
	});
	expect(trapped.snapshot().fighters[1]).toMatchObject({
		disarmed: true,
		morale: "yield",
	});
	const openField = createCombat(encounter(4), 42);
	expect(openField.advance(3_000_000)).toEqual([]);
	expect(openField.snapshot().fighters[1]).toMatchObject({
		disarmed: false,
		morale: "rout",
		x: 3,
	});
});
