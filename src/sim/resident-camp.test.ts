import { describe, expect, it } from "vitest";
import { createResident, stepResident } from "./resident";
import {
	campNames,
	campSizeOf,
	createCamp,
	residentSeed,
	stepCamp,
} from "./resident-camp";
import {
	bedOf,
	campMost,
	residentNames,
	standOf,
	woodOf,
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
		expect(restoreCamp(stored)?.residents).toEqual(camp.residents);
		const { name: _n, index: _i, ...older } = stored[0];
		const one = restoreCamp(undefined, older);
		expect(one?.residents).toHaveLength(1);
		expect(one?.residents[0]).toMatchObject({ name: 0, index: 0 });
		expect(restoreCamp(undefined)).toBeUndefined();
		expect(restoreCamp([{ x: 1 }, "nonsense"])).toBeUndefined();
		const damaged = [stored[0], { x: 1 }, stored[2]];
		expect(restoreCamp(damaged)?.residents).toHaveLength(2);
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
