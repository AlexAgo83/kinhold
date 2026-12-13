import { expect, test } from "vitest";
import { macroRelief } from "./macro-relief";

const grid = (seed: number) => {
	const values: number[] = [];
	for (let x = -9000; x < 22000; x += 1500)
		for (let y = -15000; y < 15000; y += 1500)
			values.push(macroRelief(seed, x, y));
	return values;
};

test("the same seed always draws the same relief, and another seed draws another", () => {
	expect(grid(7)).toEqual(grid(7));
	expect(grid(7)).not.toEqual(grid(8));
});

test("a world has chains that rise well above the plain and basins that sink below it", () => {
	for (const seed of [1, 7, 12345]) {
		const values = grid(seed);
		expect(Math.max(...values)).toBeGreaterThan(25);
		expect(Math.min(...values)).toBeLessThan(-15);
		expect(Math.max(...values)).toBeLessThan(400);
		expect(Math.min(...values)).toBeGreaterThan(-80);
	}
});

test("the large relief reaches the start square like any other ground, within a chain's and a basin's own bounds", () => {
	for (const seed of [1, 7, 12345])
		for (const [x, y] of [
			[0, 0],
			[1000, 1000],
			[2000, 2500],
			[3500, 500],
		] as const)
			expect(Math.abs(macroRelief(seed, x, y))).toBeLessThan(260);
});
