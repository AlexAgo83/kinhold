import { expect, test } from "vitest";
import { simplexNoise } from "./simplex";

test("simplex noise is pure, bounded, and differs by seed and layer", () => {
	let low = 1;
	let high = 0;
	for (let k = 0; k < 400; k++) {
		const x = (k % 20) * 0.37;
		const y = Math.floor(k / 20) * 0.41;
		const value = simplexNoise(7, 3, x, y, 3);
		expect(value).toBe(simplexNoise(7, 3, x, y, 3));
		low = Math.min(low, value);
		high = Math.max(high, value);
	}
	expect(low).toBeGreaterThanOrEqual(0);
	expect(high).toBeLessThanOrEqual(1);
	expect(high - low).toBeGreaterThan(0.4);
	expect(simplexNoise(8, 3, 1.3, 2.1)).not.toBe(simplexNoise(7, 3, 1.3, 2.1));
	expect(simplexNoise(7, 4, 1.3, 2.1)).not.toBe(simplexNoise(7, 3, 1.3, 2.1));
});

test("simplex noise is smooth: close points give close values", () => {
	for (let k = 0; k < 50; k++) {
		const a = simplexNoise(11, 1, k * 0.9, k * 0.3, 2);
		const b = simplexNoise(11, 1, k * 0.9 + 0.01, k * 0.3, 2);
		expect(Math.abs(a - b)).toBeLessThan(0.05);
	}
});
