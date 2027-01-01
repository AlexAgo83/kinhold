import { describe, expect, it } from "vitest";
import { deerHerd } from "./deer";
import { type CampEvent, createCamp, stepCamp } from "./resident-camp";
import {
	chunk,
	type Plant,
	type ResidentWorld,
	stockFood,
} from "./resident-model";
import { restoreCamp, snapshotCamp } from "./resident-save";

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

	it("keeps a dead resident dead, where it fell", () => {
		const camp = createCamp(4101, fire, 12, 3);
		const second = camp.residents[1];
		if (!second) throw new Error("no second resident");
		second.profile.health.torso = 0;
		stepCamp(camp, 13);
		expect(second.dead).toBeDefined();
		const at = { x: second.x, y: second.y };
		const back = restoreCamp(JSON.parse(JSON.stringify(snapshotCamp(camp))));
		stepCamp(back ?? camp, 40);
		expect(back?.residents[1]?.dead).toBeDefined();
		expect({ x: back?.residents[1]?.x, y: back?.residents[1]?.y }).toEqual(at);
		expect(back?.residents[0]?.dead).toBeUndefined();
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

it.each([false, true])(
	"keeps a camp of five fed, warm and stocked out of sight after one and three days (hunting: %s)",
	(hunting) => {
		const near = createCamp(4101, fire, 8, 5);
		const far = createCamp(4101, fire, 8, 5);
		const nearWorld = grove();
		const farWorld = grove();
		const nearDeer = deerHerd({ x: fire.x - 23, y: fire.y }, 6, 9);
		const farDeer = structuredClone(nearDeer);
		const nearEvents: CampEvent[] = [];
		const farEvents: CampEvent[] = [];
		if (hunting) {
			nearWorld.hunting = { animals: () => nearDeer, wind: () => 0 };
			farWorld.hunting = { animals: () => farDeer, wind: () => 0 };
		}
		for (const hours of [32, 80]) {
			stepCamp(near, hours, nearWorld, false, (event) =>
				nearEvents.push(event),
			);
			stepCamp(far, hours, farWorld, true, (event) => farEvents.push(event));
			if (hunting) {
				const delivered = nearEvents.filter(
					(event) => event.kind === "huntReturned",
				);
				expect(delivered.length).toBeGreaterThan(0);
				expect(
					farEvents.filter((event) => event.kind === "huntReturned"),
				).toEqual(delivered);
				// Consumed bodies leave no carcass or position in the world. The different
				// camp job cadence can put their final flight at a different location.
				const remaining = (deer: typeof nearDeer) =>
					deer.map((body) =>
						body.state === "gone" ? { state: body.state } : body,
					);
				expect(remaining(farDeer)).toEqual(remaining(nearDeer));
			}
			expect(far.roles).toEqual(near.roles);
			expect(far.stock.berries).toBe(near.stock.berries);
			expect(far.stock.rations).toBe(near.stock.rations);
			expect(stockFood(far.stock)).toBeGreaterThan(0);
			expect(far.stock.wood).toBeGreaterThan(0);
			expect(Math.abs(far.stock.wood - near.stock.wood)).toBeLessThan(4);
			for (const [at, resident] of far.residents.entries()) {
				const seen = near.residents[at];
				if (!seen) throw new Error("Missing resident");
				expect(resident.dead).toBeUndefined();
				expect(seen.dead).toBeUndefined();
				expect(resident.profile.health.belly).toBe(seen.profile.health.belly);
				expect(Math.abs(resident.warmth - seen.warmth)).toBeLessThan(8);
				expect(
					Math.abs(resident.profile.needs.hunger - seen.profile.needs.hunger),
				).toBeLessThan(2);
				expect(
					Math.abs(resident.profile.needs.fatigue - seen.profile.needs.fatigue),
				).toBeLessThan(2);
			}
		}
	},
);

it("round trips a stocked camp and derives empty stock and roles for an old list", () => {
	const camp = createCamp(4101, fire, 12, 5);
	camp.stock = { wood: 8, berries: 5, rations: 2 };
	const saved = JSON.parse(JSON.stringify(snapshotCamp(camp)));
	const restored = restoreCamp(saved);
	if (!restored) throw new Error("Missing camp");
	expect(snapshotCamp(restored)).toEqual(snapshotCamp(camp));
	restored.stock.wood -= 1;
	expect(camp.stock.wood).toBe(8);
	stepCamp(camp, 19);
	restored.stock.wood += 1;
	stepCamp(restored, 19);
	expect(snapshotCamp(restored)).toEqual(snapshotCamp(camp));

	const legacy = restoreCamp({ residents: saved.residents });
	expect(legacy?.stock).toEqual({ wood: 0, berries: 0, rations: 0 });
	expect(legacy?.roles).toEqual(saved.residentCamp.roles);
	expect(legacy?.residents).toEqual(saved.residents);
});
