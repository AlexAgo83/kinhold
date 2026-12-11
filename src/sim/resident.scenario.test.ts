import { describe, expect, it } from "vitest";
import { wound } from "./combat";
import { partHealth, worstWound } from "./field-character";
import {
	createResident,
	lit,
	type Plant,
	type ResidentWorld,
	stepResident,
} from "./resident";

const spot = { x: 100, y: 100 };
const bushRegrowth = 24;

/** Two berry bushes and an herb patch near the fire, each grown back a day after it is picked clean. */
function meadow(): ResidentWorld & { picks: number } {
	const plants: (Plant & { ripeAt: number })[] = [
		{ id: "b1", kind: "berries", at: { x: 120, y: 100 }, ripeAt: 0 },
		{ id: "b2", kind: "berries", at: { x: 90, y: 125 }, ripeAt: 0 },
		{ id: "h1", kind: "herbs", at: { x: 105, y: 80 }, ripeAt: 0 },
	];
	const world = {
		picks: 0,
		threats: () => [],
		ripe: (_from: unknown, _reach: number, hours: number) =>
			plants.filter(({ ripeAt }) => ripeAt <= hours),
		pick: (id: string, hours: number) => {
			const plant = plants.find((entry) => entry.id === id);
			if (!plant || plant.ripeAt > hours) return 0;
			plant.ripeAt = hours + bushRegrowth;
			world.picks += 1;
			return 3;
		},
	};
	return world;
}

type Sample = {
	at: number;
	doing: string;
	lit: boolean;
	warmth: number;
	hunger: number;
	fatigue: number;
	wood: number;
	away: number;
};

/** Runs a resident for `days` from `from` hours, sampling every five game minutes; `before` acts at a given hour. */
function live(
	seed: number,
	from: number,
	days: number,
	world: ResidentWorld,
	at?: { hour: number; act: (r: ReturnType<typeof createResident>) => void },
) {
	const resident = createResident(seed, spot, from);
	const samples: Sample[] = [];
	let acted = false;
	for (let hour = from; hour <= from + days * 24; hour += 1 / 12) {
		stepResident(resident, hour, world);
		if (at && !acted && hour >= at.hour) {
			at.act(resident);
			acted = true;
		}
		samples.push({
			at: hour,
			doing: resident.doing,
			lit: lit(resident, hour),
			warmth: resident.warmth,
			hunger: resident.profile.needs.hunger,
			fatigue: resident.profile.needs.fatigue,
			wood: resident.pack.wood,
			away: Math.hypot(
				resident.x - resident.bedAt.x,
				resident.y - resident.bedAt.y,
			),
		});
	}
	return { resident, samples };
}

describe("a resident over five game days with no one at the controls", () => {
	const world = meadow();
	const { resident, samples } = live(4101, 8, 5, world, {
		// Day 2, ten in the morning: a bad cut on the left arm.
		hour: 8 + 26,
		act: (r) => {
			wound(r.profile, "leftArm", 10, true, r.clock);
		},
	});

	it("stays alive, warm and fed, with its belly whole and wood in hand", () => {
		expect(Math.min(...samples.map(({ warmth }) => warmth))).toBeGreaterThan(
			30,
		);
		expect(Math.min(...samples.map(({ hunger }) => hunger))).toBeGreaterThan(
			10,
		);
		expect(Math.max(...samples.map(({ fatigue }) => fatigue))).toBeLessThan(90);
		expect(resident.profile.health.belly).toBe(100);
		expect(Math.min(...samples.map(({ wood }) => wood))).toBeGreaterThan(0);
	});

	it("forages and gathers wood for itself", () => {
		expect(world.picks).toBeGreaterThan(3);
		expect(samples.some(({ doing }) => doing === "gathering")).toBe(true);
		expect(samples.some(({ doing }) => doing === "foraging")).toBe(true);
		expect(samples.some(({ doing }) => doing === "eating")).toBe(true);
	});

	it("lights a fire at dusk and sleeps by it every night", () => {
		for (const night of [0, 1, 2, 3, 4]) {
			const base = 8 + night * 24;
			const dusk = samples.filter(
				({ at }) => at >= base + 12 && at < base + 14,
			);
			expect(dusk.some(({ lit: burning }) => burning)).toBe(true);
			const dark = samples.filter(
				({ at }) => at >= base + 15 && at < base + 21,
			);
			const rest = dark.filter(
				({ doing }) =>
					doing === "sleeping" || doing === "lighting" || doing === "toFire",
			);
			expect(rest.length).toBe(dark.length);
			expect(
				dark.filter(({ doing }) => doing === "sleeping").length,
			).toBeGreaterThan(dark.length / 2);
		}
	});

	it("gets up and leaves its bed in the morning", () => {
		for (const day of [1, 2, 3]) {
			const morning = samples.find(
				({ at }) => Math.abs(at - (8 + day * 24 - 0.5)) < 0.01,
			);
			expect(morning?.doing).not.toBe("sleeping");
			expect(morning?.away).toBeGreaterThan(1.5);
		}
	});

	it("heals the wound it took on day 2", () => {
		expect(resident.profile.wounds.length).toBe(1);
		expect(resident.profile.wounds[0]?.bleeding).toBe(false);
		expect(worstWound(resident.profile, resident.clock)).toBeUndefined();
		expect(partHealth(resident.profile, "leftArm", resident.clock)).toBe(100);
	});

	it("gives the same five days from the same seed", () => {
		const again = live(4101, 8, 5, meadow(), {
			hour: 8 + 26,
			act: (r) => {
				wound(r.profile, "leftArm", 10, true, r.clock);
			},
		});
		expect(again.resident).toEqual(resident);
	});

	it("every decision carries a reason", () => {
		expect(resident.reason.length).toBeGreaterThan(0);
	});
});

describe("a resident with nothing to pick", () => {
	it("goes hungry once its rations are eaten, and its belly gives out", () => {
		const { resident, samples } = live(4101, 8, 8, {
			ripe: () => [],
			pick: () => 0,
			threats: () => [],
		});
		expect(Math.min(...samples.map(({ hunger }) => hunger))).toBe(0);
		expect(resident.profile.health.belly).toBeLessThan(100);
	});
});
