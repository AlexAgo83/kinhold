import { expect, test } from "vitest";
import { raining } from "../sim/weather";
import { rainShare } from "./region-weather";

/** The first game hour that rains and the first hour after that ends it. */
function firstSpell() {
	let start = 0;
	while (!raining(start)) start += 0.25;
	let end = start;
	while (raining(end)) end += 0.25;
	return { start, end };
}

test("rain builds up before a spell and dies away after it", () => {
	const { start, end } = firstSpell();
	expect(rainShare(start - 1)).toBe(0);
	expect(rainShare(start)).toBeGreaterThan(0);
	expect(rainShare(start)).toBeLessThan(1);
	expect(rainShare((start + end) / 2)).toBe(1);
	expect(rainShare(end + 1)).toBe(0);
});
