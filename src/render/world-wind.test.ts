import { expect, test } from "vitest";
import { gustAt, windAt } from "./world-wind";

test("the same game time always brings the same wind, and each day its own", () => {
	expect(windAt(30.25)).toEqual(windAt(30.25));
	const noons = [12, 36, 60, 84].map((hours) => windAt(hours).direction);
	expect(new Set(noons.map((d) => d.toFixed(3))).size).toBe(4);
});

test("gusts come and go within an hour", () => {
	const strengths = Array.from(
		{ length: 60 },
		(_, minute) => windAt(10 + minute / 60).strength,
	);
	expect(Math.max(...strengths) - Math.min(...strengths)).toBeGreaterThan(0.1);
});

test("a gust is a band that travels down the wind across the grass", () => {
	const wind = { direction: 0, strength: 1 };
	const band = (minutes: number) => {
		let best = 0;
		let at = 0;
		for (let x = 0; x < 26; x += 0.25) {
			const gust = gustAt(x, 5, minutes, wind);
			if (gust > best) [best, at] = [gust, x];
		}
		return at;
	};
	expect(band(0.5)).toBeGreaterThan(band(0));
	expect(gustAt(3, 0, 0, { direction: 0, strength: 0 })).toBe(0);
	for (let x = 0; x < 30; x++)
		expect(gustAt(x, 0, 1, wind)).toBeLessThanOrEqual(1);
});
