import { expect, test } from "vitest";
import { daylightAt } from "./ford-light";

// The light at every minute of one day, computed once for the tests below.
const minutes = Array.from({ length: 24 * 60 + 1 }, (_, minute) =>
	daylightAt(minute / 60),
);

// What the player sees: each light's colour scaled by its intensity, plus fog, sky and environment.
const channels = (light: ReturnType<typeof daylightAt>) => [
	light.sunColour.r * light.sun,
	light.sunColour.g * light.sun,
	light.sunColour.b * light.sun,
	light.ambientColour.r * light.ambient,
	light.ambientColour.g * light.ambient,
	light.ambientColour.b * light.ambient,
	light.fog.r,
	light.fog.g,
	light.fog.b,
	light.sky,
	light.environment,
];

test("changes the light by under 3% per game minute through a whole day", () => {
	const day = minutes.map(channels);
	const peaks = new Array<number>(day[0]?.length ?? 0).fill(0);
	for (const values of day)
		for (let index = 0; index < values.length; index++) {
			const value = values[index] ?? 0;
			if (!Number.isFinite(value)) throw new Error("NaN in the daylight");
			if (value > (peaks[index] ?? 0)) peaks[index] = value;
		}
	let largest = 0;
	for (let minute = 1; minute < day.length; minute++) {
		const now = day[minute] ?? [];
		const before = day[minute - 1] ?? [];
		for (let index = 0; index < now.length; index++) {
			const step =
				Math.abs((now[index] ?? 0) - (before[index] ?? 0)) /
				(peaks[index] || 1);
			if (step > largest) largest = step;
		}
	}
	expect(largest).toBeLessThan(0.03);
});

test("keeps the shadow light at least 9 degrees above the horizon and never vertical", () => {
	let lowest = 1;
	let highest = 0;
	for (const { direction } of minutes) {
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
