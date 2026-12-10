import { expect, test } from "vitest";
import { raining } from "./weather";

const hoursOf = (days: number) =>
	Array.from({ length: days * 24 }, (_, hour) => hour + 0.5);

test("the weather is the same for a given hour, every time", () => {
	const hours = hoursOf(30);
	expect(hours.map(raining)).toEqual(hours.map(raining));
});

test("rain comes in spells of a few hours on about a third of the days", () => {
	const wet = hoursOf(300).filter(raining);
	const days = new Set(wet.map((hour) => Math.floor(hour / 24)));
	expect(days.size).toBeGreaterThan(70);
	expect(days.size).toBeLessThan(140);
	// A spell lasts two hours or more.
	expect(wet.length / days.size).toBeGreaterThanOrEqual(2);
});
