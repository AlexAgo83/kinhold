import { describe, expect, it } from "vitest";
import { createResident, stepResident } from "./resident";
import {
	type CampEvent,
	campNames,
	campSizeOf,
	createCamp,
	residentSeed,
	stepCamp,
} from "./resident-camp";
import {
	bedOf,
	campMost,
	chunk,
	farChunk,
	residentNames,
	roleHungerMargin,
	standOf,
	starving,
	woodLow,
	woodOf,
	woodTrip,
} from "./resident-model";
import { restoreCamp, snapshotCamp } from "./resident-save";

const fire = { x: 100, y: 100 };
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
	Math.hypot(a.x - b.x, a.y - b.y);

describe("a camp", () => {
	it("keeps the places the single resident always had for its first one", () => {
		expect(bedOf(fire)).toEqual({ x: 98.2, y: 100.6 });
		expect(standOf(fire)).toEqual({ x: 101, y: 100 });
		expect(woodOf(fire)).toEqual({ x: 105, y: 93 });
		expect(createResident(7, fire, 12)).toMatchObject({ index: 0, name: 0 });
	});

	it("gives every resident its own seed, name and bed, apart from the others", () => {
		const camp = createCamp(4101, fire, 12, campMost);
		const rs = camp.residents;
		expect(rs).toHaveLength(campMost);
		expect(new Set(rs.map((r) => r.seed)).size).toBe(campMost);
		expect(new Set(rs.map((r) => r.name)).size).toBe(campMost);
		for (const [i, a] of rs.entries())
			for (const b of rs.slice(i + 1)) {
				expect(apart(a.bedAt, b.bedAt)).toBeGreaterThan(1.9);
				expect(apart(a.standAt, b.standAt)).toBeGreaterThan(1.5);
				expect(apart(a.bedAt, b.standAt)).toBeGreaterThan(1.2);
				expect(apart(b.bedAt, a.standAt)).toBeGreaterThan(1.2);
			}
		for (const r of rs) expect(apart(r.bedAt, fire)).toBeLessThan(3.5);
	});

	it("draws three to five residents from the world seed, and the same ones every time", () => {
		const sizes = new Set<number>();
		for (let world = 1; world < 200; world++) sizes.add(campSizeOf(world));
		expect([...sizes].sort()).toEqual([3, 4, 5]);
		expect(campSizeOf(11)).toBe(campSizeOf(11));
		expect(campNames(9, 5)).toEqual(campNames(9, 5));
		expect(campNames(9, 5).every((name) => name < residentNames)).toBe(true);
		expect(residentSeed(9, 0)).toBe(9);
		expect(residentSeed(9, 1)).not.toBe(residentSeed(9, 2));
	});

	it("keeps a camp of one as the single resident was", () => {
		const camp = createCamp(4101, fire, 12, 1);
		const lone = createResident(4101, fire, 12);
		stepCamp(camp, 30);
		stepResident(lone, 30);
		expect(camp.residents).toHaveLength(1);
		expect(camp.residents[0]).toEqual(lone);
	});

	it("saves every resident and reads them back, and reads an older single resident as a camp of one", () => {
		const camp = createCamp(4101, fire, 12, 4);
		stepCamp(camp, 20);
		const stored = JSON.parse(JSON.stringify(snapshotCamp(camp)));
		const restored = restoreCamp(stored);
		if (!restored) throw new Error("Missing camp");
		expect(snapshotCamp(restored)).toEqual(stored);
		const { name: _n, index: _i, ...older } = stored.residents[0];
		const one = restoreCamp(undefined, older);
		expect(one?.residents).toHaveLength(1);
		expect(one?.residents[0]).toMatchObject({ name: 0, index: 0 });
		expect(restoreCamp(undefined)).toBeUndefined();
		expect(restoreCamp([{ x: 1 }, "nonsense"])).toBeUndefined();
		const damaged = [stored.residents[0], { x: 1 }, stored.residents[2]];
		expect(restoreCamp(damaged)?.residents).toHaveLength(2);
	});

	it.each([false, true])(
		"stores and draws from the stock before choosing a job (far: %s)",
		(far) => {
			const camp = createCamp(4101, fire, 12, 3);
			const [donor, receiver, third] = camp.residents;
			if (!donor || !receiver || !third) throw new Error("Missing residents");
			donor.pack = {
				wood: woodLow + woodTrip + 3,
				rations: 3,
				berries: 6,
				herbs: 2,
			};
			receiver.pack = { wood: woodLow - 2, rations: 0, berries: 0, herbs: 0 };
			receiver.profile.needs.hunger = 48;
			third.pack.wood = woodLow;
			stepCamp(camp, 12 + (far ? farChunk : chunk), undefined, far);
			expect(donor.pack).toEqual({
				wood: woodLow + woodTrip,
				rations: 2,
				berries: 0,
				herbs: 2,
			});
			expect(receiver.pack).toEqual({
				wood: woodLow,
				rations: 0,
				berries: 6,
				herbs: 0,
			});
			expect(receiver.task?.kind).toBe("eat");
			expect(camp.stock).toEqual({ wood: 1, rations: 1, berries: 0 });
		},
	);

	it("changes each role at most once while hunger oscillates around starvation for a day", () => {
		const camp = createCamp(4101, fire, 12, 3);
		const [keeper, successor] = camp.residents;
		if (!keeper || !successor) throw new Error("Missing keepers");
		keeper.pack.rations = 0;
		const events: CampEvent[] = [];
		const notify = (event: CampEvent) => events.push(event);
		for (let hour = 0; hour < 24; hour++) {
			keeper.profile.needs.hunger = hour % 2 === 0 ? 34 : 28;
			stepCamp(camp, 13 + hour, undefined, false, notify);
			if (hour === 0) expect(camp.roles[0]).toBe("fireKeeper");
		}
		expect(events).toEqual([
			{ kind: "role", name: keeper.name, role: undefined },
			{ kind: "role", name: successor.name, role: "fireKeeper" },
		]);
		expect(camp.roles[0]).toBeUndefined();
		expect(camp.roles[1]).toBe("fireKeeper");

		keeper.profile.needs.hunger = starving + roleHungerMargin + 1;
		stepCamp(camp, 36 + chunk);
		expect(camp.roles[0]).toBeDefined();
		expect(camp.roles[1]).toBe("fireKeeper");
	});

	it("draws rations at night for a starving resident", () => {
		const camp = createCamp(4101, fire, 22, 3);
		const resident = camp.residents[1];
		if (!resident) throw new Error("Missing resident");
		resident.pack.rations = 0;
		resident.profile.needs.hunger = starving - 1;
		camp.stock.rations = 2;
		stepCamp(camp, 22 + chunk);
		expect(resident.pack.rations).toBe(2);
		expect(resident.task?.kind).toBe("eat");
		expect(camp.stock.rations).toBe(0);
	});

	it("assigns the keeper in camp order and the gatherers by seed", () => {
		const camp = createCamp(4101, fire, 12, 3);
		const [first, second] = camp.residents
			.slice(1)
			.sort((a, b) => a.seed - b.seed);
		if (!first || !second) throw new Error("Missing gatherers");
		expect(camp.roles[0]).toBe("fireKeeper");
		expect(camp.roles[camp.residents.indexOf(first)]).toBe("forager");
		expect(camp.roles[camp.residents.indexOf(second)]).toBe("woodcutter");
		expect(camp.roles).toEqual(createCamp(4101, fire, 12, 3).roles);
	});

	it.each([false, true])(
		"reassigns the fire on death and removes a starving gatherer (far: %s)",
		(far) => {
			const camp = createCamp(4101, fire, 12, 5);
			const [keeper, successor] = camp.residents;
			if (!keeper || !successor) throw new Error("Missing keepers");
			keeper.profile.health.torso = 0;
			const events: CampEvent[] = [];
			const step = far ? farChunk : chunk;
			stepCamp(camp, 12 + step, undefined, far, (event) => events.push(event));
			expect(keeper.dead).toBeDefined();
			expect(camp.roles[0]).toBeUndefined();
			expect(camp.roles[1]).toBe("fireKeeper");
			expect(events).toContainEqual({
				kind: "role",
				name: successor.name,
				role: "fireKeeper",
			});

			const forager = camp.roles.indexOf("forager");
			const starvingResident = camp.residents[forager];
			if (!starvingResident) throw new Error("Missing forager");
			starvingResident.profile.needs.hunger = starving - 1;
			const previous = [...camp.roles];
			stepCamp(camp, 12 + 2 * step, undefined, far);
			previous[forager] = undefined;
			expect(camp.roles).toEqual(previous);

			starvingResident.profile.needs.hunger = starving + roleHungerMargin + 1;
			stepCamp(camp, 12 + 3 * step, undefined, far);
			expect(camp.roles[forager]).toBe("forager");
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

	it("keeps saved roles relevant to hunger hysteresis after loading", () => {
		const camp = createCamp(4101, fire, 12, 3);
		const [keeper, , gatherer] = camp.residents;
		if (!keeper || !gatherer) throw new Error("Missing residents");
		keeper.profile.needs.hunger = gatherer.profile.needs.hunger = 34;
		camp.roles[2] = undefined;
		const saved = JSON.parse(JSON.stringify(snapshotCamp(camp)));
		const restored = restoreCamp(saved);
		if (!restored) throw new Error("Missing camp");
		expect(snapshotCamp(restored)).toEqual(saved);
		stepCamp(restored, 12 + chunk);
		expect(restored.roles).toEqual(camp.roles);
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
});
