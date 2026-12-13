import { expect, test } from "vitest";
import {
	seabedEarth,
	seabedFull,
	seabedShare,
	seabedTop,
} from "./ground-seabed";
import { seaLevel } from "./island";

test("the sea floor lays nothing above the waterline and its full weight 6 m under it", () => {
	expect(seabedShare(seaLevel + seabedTop)).toBe(0);
	expect(seabedShare(seaLevel + 10)).toBe(0);
	expect(seabedShare(seaLevel - seabedFull)).toBe(1);
	expect(seabedShare(seaLevel - 40)).toBe(1);
	const middle = seabedShare(seaLevel - 2.75);
	expect(middle).toBeGreaterThan(0.4);
	expect(middle).toBeLessThan(0.6);
});

test("the water wears the meadow to earth before the sand comes", () => {
	expect(seabedEarth(seaLevel + seabedTop)).toBe(0);
	expect(seabedEarth(seaLevel - 1)).toBe(1);
	expect(seabedEarth(seaLevel)).toBeGreaterThan(seabedShare(seaLevel));
});

test("both shares only grow with depth", () => {
	let share = 0;
	let earth = 0;
	for (let height = seaLevel + 2; height >= seaLevel - 10; height -= 0.125) {
		expect(seabedShare(height)).toBeGreaterThanOrEqual(share);
		expect(seabedEarth(height)).toBeGreaterThanOrEqual(earth);
		share = seabedShare(height);
		earth = seabedEarth(height);
	}
});
