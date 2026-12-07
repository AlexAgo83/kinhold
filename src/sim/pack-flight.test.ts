import { expect, test } from "vitest";
import { fleePace, fleeSpeed, onLegs } from "./pack-flight";

test("a fleer runs slower the more its legs are hurt, down to a fifth of its pace", () => {
	expect(fleePace({ maxHealth: 75 })).toBe(fleeSpeed);
	expect(fleePace({ maxHealth: 75, legs: 11.25 })).toBeCloseTo(fleeSpeed * 0.6);
	expect(fleePace({ maxHealth: 75, legs: 22.5 })).toBeCloseTo(fleeSpeed * 0.2);
	expect(fleePace({ maxHealth: 75, legs: 200 })).toBeCloseTo(fleeSpeed * 0.2);
});

test("the draw that landed a blow picks the legs as often as blows on members do", () => {
	const draws = Array.from({ length: 100 }, (_, index) => (index + 0.5) / 100);
	const landed = draws.filter((roll) => roll < 0.6);
	const legs = landed.filter((roll) => onLegs(roll, 0.6, "knife")).length;
	expect(legs / landed.length).toBeCloseTo(0.3, 1);
	expect(onLegs(0.1, 0.6, "knife")).toBe(onLegs(0.1, 0.6, "knife"));
});
