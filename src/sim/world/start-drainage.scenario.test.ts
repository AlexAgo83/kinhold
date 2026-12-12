import { expect, test } from "vitest";
import { ravineAt, ravineField } from "./start-drainage";

test("the start ravines are carved by the water, the same for a seed, and nowhere off their grid", () => {
	const field = ravineField(11);
	expect(ravineField(11)).toBe(field);
	let cut = 0;
	let deepest = 0;
	for (const depth of field) {
		if (depth > 0.5) cut++;
		deepest = Math.max(deepest, depth);
	}
	// Some of the hill country is cut, not all of it, and no ravine is deeper than its cap.
	expect(cut).toBeGreaterThan(field.length * 0.002);
	expect(cut).toBeLessThan(field.length * 0.2);
	expect(deepest).toBeLessThanOrEqual(9);
	expect(ravineAt(field, -5000, 1000)).toBe(0);
	expect(ravineAt(field, 1000, 9000)).toBe(0);
});

// Its own test: a second field is a second full run, and each test keeps to its own budget.
test("another seed draws other ravines", () => {
	expect(ravineField(7)).not.toEqual(ravineField(11));
});
