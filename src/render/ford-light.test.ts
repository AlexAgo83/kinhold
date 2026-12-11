import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { expect, test } from "vitest";
import { daylightAt, groundCooling, leaving, skyBodies } from "./ford-light";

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

test("keeps the shadow light at least 7 degrees above the horizon and never vertical", () => {
	let lowest = 1;
	let highest = 0;
	for (const { direction } of minutes) {
		const rise = -direction.y / direction.length();
		lowest = Math.min(lowest, rise);
		highest = Math.max(highest, rise);
	}
	expect(lowest).toBeGreaterThan(Math.sin((7 * Math.PI) / 180));
	expect(lowest).toBeLessThan(Math.sin((10 * Math.PI) / 180));
	expect(highest).toBeLessThan(Math.sin((65 * Math.PI) / 180));
	expect(highest).toBeGreaterThan(Math.sin((55 * Math.PI) / 180));
});

// Where the sun stands: degrees from east (+x) through south (-z), and degrees above the horizon.
const sunAt = (hour: number) => {
	const { direction } = daylightAt(hour);
	const toSun = direction.scale(-1 / direction.length());
	return {
		bearing: (Math.atan2(-toSun.z, toSun.x) * 180) / Math.PI,
		elevation: (Math.asin(toSun.y) * 180) / Math.PI,
	};
};

test("the sun rises in the east, peaks in the south at noon and sets in the west", () => {
	const morning = sunAt(7);
	const noon = sunAt(12);
	const evening = sunAt(17);
	expect(morning.bearing).toBeCloseTo(15, 0);
	expect(noon.bearing).toBeCloseTo(90, 0);
	expect(evening.bearing).toBeCloseTo(165, 0);
	expect(noon.elevation).toBeCloseTo(62, 0);
	expect(morning.elevation).toBeLessThan(25);
	expect(evening.elevation).toBeCloseTo(morning.elevation, 6);
	// At sunrise and sunset the sun stands low on the horizon, east then west.
	expect(sunAt(6).elevation).toBeCloseTo(8, 0);
	expect(sunAt(6).bearing).toBeCloseTo(0, 0);
	expect(Math.abs(sunAt(18).bearing)).toBeCloseTo(180, 0);
});

test("the moon takes the opposite arc at night", () => {
	expect(sunAt(19).bearing).toBeLessThan(30);
	expect(sunAt(0).bearing).toBeCloseTo(90, 0);
	expect(sunAt(5).bearing).toBeGreaterThan(150);
});

test("a low sun gives its lost ground light back as sky fill", () => {
	// The ground faces up: it gets the light's vertical share plus the fill. It never gets less than when
	// the light was held at 25 degrees, which is what kept dawn and dusk from going black.
	const floor = Math.sin((25 * Math.PI) / 180);
	for (const light of minutes) {
		const ground = light.sun * -light.direction.y + light.ambient;
		expect(ground).toBeGreaterThanOrEqual(light.sun * floor + 0.42 - 1e-9);
	}
});

test("keeps the night moonlit, never black", () => {
	const midnight = daylightAt(0);
	expect(midnight.sun).toBeGreaterThan(0.5);
	expect(midnight.ambient).toBeGreaterThan(0.4);
	expect(midnight.sky).toBeGreaterThan(0.3);
});

test("the sun and the moon cross the sky, one up while the other is down", () => {
	const noon = skyBodies(12);
	expect(noon.sun.toward.y).toBeGreaterThan(0.8);
	expect(noon.sun.shown).toBe(1);
	expect(noon.moon.shown).toBe(0);
	const midnight = skyBodies(0);
	expect(midnight.moon.toward.y).toBeGreaterThan(0.8);
	expect(midnight.sun.shown).toBe(0);
	// Morning in the east (+x), evening in the west (-x).
	expect(skyBodies(8).sun.toward.x).toBeGreaterThan(0);
	expect(skyBodies(16).sun.toward.x).toBeLessThan(0);
	expect(skyBodies(12).sun.toward.length()).toBeCloseTo(1, 5);
});

test("a pass leaves out the meshes named, from its layer on, reusing one list", () => {
	const meshes = ["ground-cover-1", "region-flora-shrub-2", "tree_small-3"].map(
		(name) => ({ name }) as AbstractMesh,
	);
	const list = leaving(/^region-flora-shrub/, 1);
	expect(list(0, meshes, 3)).toBeNull();
	const far = list(1, meshes, 3);
	expect(far?.map(({ name }) => name)).toEqual([
		"ground-cover-1",
		"tree_small-3",
	]);
	expect(list(2, meshes, 2)).toBe(far);
	expect(far?.map(({ name }) => name)).toEqual(["ground-cover-1"]);
	expect(list(1, null, 0)).toBeNull();
});

test("the light on the ground is as warm as noon at noon and much cooler under the moon", () => {
	expect(groundCooling(12)).toBeCloseTo(1, 9);
	for (const hour of [21, 23, 2, 4])
		expect(groundCooling(hour)).toBeGreaterThan(1.3);
});
