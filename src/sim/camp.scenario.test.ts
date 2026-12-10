import { expect, test } from "vitest";
import {
	burning,
	canLight,
	type Fire,
	finishLighting,
	fireComfort,
	startLighting,
	warmedBy,
} from "./camp";
import { raining } from "./weather";

/** The first hours, every quarter of an hour over many days, where it rains and where it is dry. */
const quarters = Array.from({ length: 24 * 4 * 60 }, (_, index) => index / 4);
const wet = quarters.filter(raining);
const dry = quarters.filter((hour) => !raining(hour));

test("a fire needs two gathered wood", () => {
	expect([canLight(0), canLight(1), canLight(2), canLight(5)]).toEqual([
		false,
		false,
		true,
		true,
	]);
});

test("lighting takes a few seconds, then a dry try always catches", () => {
	for (const hour of dry.slice(0, 50)) {
		const lighting = startLighting({ x: 3, y: 4 }, hour - 0.08);
		expect(finishLighting(lighting, hour - 0.05)).toBe("lighting");
		const fire = finishLighting(lighting, hour);
		if (raining(lighting.until)) continue;
		expect(fire).toEqual({ x: 3, y: 4, litAt: lighting.until });
	}
});

test("in the rain many tries fail, the same way every time", () => {
	const tries = wet
		.slice(0, 200)
		.map((hour) =>
			finishLighting(startLighting({ x: 0, y: 0 }, hour - 0.08), hour),
		);
	const failed = tries.filter((result) => result === "failed").length;
	expect(failed).toBeGreaterThan(80);
	expect(failed).toBeLessThan(200);
	expect(
		wet
			.slice(0, 200)
			.map((hour) =>
				finishLighting(startLighting({ x: 0, y: 0 }, hour - 0.08), hour),
			),
	).toEqual(tries);
});

test("a fire burns four hours, then is out", () => {
	const fire: Fire = { x: 0, y: 0, litAt: 20 };
	expect([
		burning(fire, 19.9),
		burning(fire, 20),
		burning(fire, 23.9),
		burning(fire, 24),
	]).toEqual([false, true, true, false]);
});

test("a lit fire warms those within four metres, and no one once it is out", () => {
	const fire: Fire = { x: 10, y: 10, litAt: 20 };
	expect(warmedBy(fire, { x: 13, y: 12 }, 21)).toBe(true);
	expect(warmedBy(fire, { x: 15, y: 10 }, 21)).toBe(false);
	expect(warmedBy(fire, { x: 10, y: 10 }, 25)).toBe(false);
	expect(warmedBy(undefined, { x: 10, y: 10 }, 21)).toBe(false);
	expect(fireComfort(2)).toEqual({ fatigue: 12, morale: 4 });
});
