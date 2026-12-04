import { expect, test } from "vitest";
import { daylightAt } from "./ford-light";

// What the player sees: each light's colour scaled by its intensity, plus fog, sky and environment.
const channels = (hour: number) => {
	const light = daylightAt(hour);
	return [
		...light.sunColour.asArray().map((value) => value * light.sun),
		...light.ambientColour.asArray().map((value) => value * light.ambient),
		...light.fog.asArray(),
		light.sky,
		light.environment,
	];
};

test("changes the light by under 3% per game minute through a whole day", () => {
	const day = Array.from({ length: 24 * 60 + 1 }, (_, minute) =>
		channels(minute / 60),
	);
	const peaks = channels(12).map((_, index) =>
		Math.max(...day.map((values) => values[index] ?? 0)),
	);
	let largest = 0;
	for (let minute = 1; minute < day.length; minute++) {
		const now = day[minute] ?? [];
		const before = day[minute - 1] ?? [];
		now.forEach((value, index) => {
			if (!Number.isFinite(value)) throw new Error(`NaN at minute ${minute}`);
			const step = Math.abs(value - (before[index] ?? 0)) / (peaks[index] ?? 1);
			largest = Math.max(largest, step);
		});
	}
	expect(largest).toBeLessThan(0.03);
});

test("keeps the shadow light at least 9 degrees above the horizon and never vertical", () => {
	let lowest = 1;
	let highest = 0;
	for (let minute = 0; minute < 24 * 60; minute++) {
		const { direction } = daylightAt(minute / 60);
		const rise = -direction.y / direction.length();
		lowest = Math.min(lowest, rise);
		highest = Math.max(highest, rise);
	}
	expect(lowest).toBeGreaterThan(Math.sin((9 * Math.PI) / 180));
	expect(highest).toBeLessThan(0.99);
});

test("keeps the night moonlit, never black", () => {
	const midnight = daylightAt(0);
	expect(midnight.sun).toBeGreaterThan(0.5);
	expect(midnight.ambient).toBeGreaterThan(0.4);
	expect(midnight.sky).toBeGreaterThan(0.3);
});
