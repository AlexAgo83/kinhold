import { describe, expect, it } from "vitest";
import { createCamp, stepCamp } from "./resident-camp";
import {
	chunk,
	type Plant,
	type ResidentWorld,
	stockFood,
} from "./resident-model";

const fire = { x: 100, y: 100 };

/** Two ripe bushes near the fire, picked clean once, and nothing to fear. */
function bushes() {
	const left = new Set(["east", "west"]);
	const plants: Plant[] = [
		{ id: "east", kind: "berries", at: { x: 112, y: 100 } },
		{ id: "west", kind: "berries", at: { x: 88, y: 104 } },
	];
	const picked: string[] = [];
	const world: ResidentWorld = {
		ripe: () => plants.filter(({ id }) => left.has(id)),
		pick(id) {
			if (!left.delete(id)) return 0;
			picked.push(id);
			return 3;
		},
		threats: () => [],
	};
	return { world, picked };
}

describe("a camp over days", () => {
	it("lights one fire for the whole camp, and every resident is warmed by it", () => {
		const camp = createCamp(4101, fire, 17, 3);
		stepCamp(camp, 19.5);
		const fires = camp.residents.map((r) => r.fire?.litAt);
		expect(fires.every((litAt) => litAt !== undefined)).toBe(true);
		expect(new Set(fires).size).toBe(1);
		expect(camp.residents.every((r) => r.warmth > 40)).toBe(true);
	});

	it("never sends two residents to the same bush at once", () => {
		const camp = createCamp(4101, fire, 6.6, 3);
		for (const r of camp.residents) {
			r.pack.berries = 0;
			r.pack.rations = 0;
			r.profile.needs.hunger = 50;
		}
		const { world, picked } = bushes();
		let overlap = 0;
		for (let hour = 6.6; hour < 12; hour += 0.02) {
			stepCamp(camp, hour, world);
			const going = camp.residents
				.filter((r) => !r.dead && r.task?.kind === "forage")
				.map((r) => r.task?.plant?.id);
			if (new Set(going).size !== going.length) overlap++;
		}
		expect(overlap).toBe(0);
		expect(picked.sort()).toEqual(["east", "west"]);
	});

	it("goes through four days with every resident living by its own needs", () => {
		const camp = createCamp(4101, fire, 6, 5);
		stepCamp(camp, 6 + 96, undefined, true);
		for (const r of camp.residents) {
			expect(Number.isFinite(r.warmth)).toBe(true);
			expect(r.clock).toBeCloseTo(102, 5);
		}
		expect(
			new Set(camp.residents.map((r) => `${r.bedAt.x},${r.bedAt.y}`)).size,
		).toBe(5);
	});
});

/** Enough ripe bushes for five residents, each growing back one day after it is picked. */
function grove(): ResidentWorld {
	const plants: Plant[] = Array.from({ length: 16 }, (_, index) => ({
		id: String(index),
		at: { x: 85 + index * 2, y: 120 },
		kind: "berries",
	}));
	const ripeAt = new Map<string, number>();
	return {
		ripe: (_from, _reach, hours) =>
			plants.filter(({ id }) => (ripeAt.get(id) ?? 0) <= hours),
		pick(id, hours) {
			if ((ripeAt.get(id) ?? 0) > hours) return 0;
			ripeAt.set(id, hours + 24);
			return 3;
		},
		threats: () => [],
	};
}

it("keeps a reserve of food or wood for three days in a camp of five with a living forager", () => {
	const camp = createCamp(4101, fire, 8, 5);
	const world = grove();
	stepCamp(camp, 14, world);
	expect(camp.stock.wood).toBeGreaterThan(0);
	expect(camp.stock.berries).toBeGreaterThan(0);
	let emptySince: number | undefined;
	let withoutForager = false;
	for (let tick = 1; tick <= 72 / chunk; tick++) {
		const hours = 14 + tick * chunk;
		stepCamp(camp, hours, world);
		const hasForager = camp.roles.some(
			(role, at) => role === "forager" && !camp.residents[at]?.dead,
		);
		if (!hasForager) withoutForager = true;
		if (hasForager && camp.stock.wood === 0 && stockFood(camp.stock) === 0)
			emptySince ??= hours;
	}
	expect(withoutForager).toBe(false);
	expect(emptySince).toBeUndefined();
	expect(camp.residents.every((resident) => !resident.dead)).toBe(true);
});

it("keeps the same stock, roles and needs out of sight after one and three days", () => {
	const near = createCamp(4101, fire, 8, 5);
	const far = createCamp(4101, fire, 8, 5);
	const nearWorld = grove();
	const farWorld = grove();
	const living = (camp: typeof near) =>
		camp.residents.filter((resident) => !resident.dead).map(({ name }) => name);
	const allNames = living(near);
	// Quarter-hour ticks can shift fire and gathering times. Allow 2 wood,
	// 1 point per body need and 5 warmth points, with exact food counts.
	for (const elapsed of [24, 72]) {
		stepCamp(near, 8 + elapsed, nearWorld);
		stepCamp(far, 8 + elapsed, farWorld, true);
		expect(living(near)).toEqual(allNames);
		expect(living(far)).toEqual(living(near));
		expect(far.roles).toEqual(near.roles);
		expect(Math.abs(far.stock.wood - near.stock.wood)).toBeLessThanOrEqual(2);
		expect(far.stock.berries).toBe(near.stock.berries);
		expect(far.stock.rations).toBe(near.stock.rations);
		for (const [at, resident] of near.residents.entries()) {
			const distant = far.residents[at];
			if (!distant) throw new Error("Missing resident");
			const a = resident.profile.needs;
			const b = distant.profile.needs;
			for (const need of ["hunger", "fatigue", "morale"] as const)
				expect(Math.abs(a[need] - b[need])).toBeLessThanOrEqual(1);
			expect(Math.abs(resident.warmth - distant.warmth)).toBeLessThanOrEqual(5);
		}
	}
});
