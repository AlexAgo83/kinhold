import { describe, expect, it } from "vitest";
import { createResident, type ResidentWorld, stepResident } from "./resident";
import { barren } from "./resident-model";
import { restoreResident, snapshotResident } from "./resident-save";

const spot = { x: 50, y: 50 };
const hostileAt = (x: number, y: number): ResidentWorld => ({
	...barren,
	threats: () => [{ x, y }],
});

describe("a resident with hostiles about", () => {
	it("runs from the nearest one, away from it, and says so", () => {
		const r = createResident(1, spot, 12);
		const before = { x: r.x, y: r.y };
		stepResident(r, 12.1, hostileAt(r.x - 10, r.y));
		expect(r.doing).toBe("fleeing");
		expect(r.reason).toMatch(/running/);
		expect(r.x).toBeGreaterThan(before.x + 20);
	});

	it("is bitten once caught, once an hour at most, and bleeds", () => {
		const r = createResident(1, spot, 12);
		const world = hostileAt(r.x - 0.5, r.y);
		stepResident(r, 12.02, world);
		expect(r.profile.wounds).toHaveLength(1);
		expect(r.profile.wounds[0]?.bleeding).toBe(true);
		const bittenAt = r.bitten;
		stepResident(r, 12.1, hostileAt(r.x - 0.5, r.y));
		expect(r.profile.wounds).toHaveLength(1);
		expect(r.bitten).toBe(bittenAt);
	});

	it("is not bitten by something further than a few steps away", () => {
		const r = createResident(1, spot, 12);
		stepResident(r, 12.3, hostileAt(r.x - 25, r.y));
		expect(r.profile.wounds).toHaveLength(0);
	});

	it("follows no hostile out of sight", () => {
		const r = createResident(1, spot, 12);
		stepResident(r, 12.5, hostileAt(r.x - 1, r.y), true);
		expect(r.doing).not.toBe("fleeing");
		expect(r.profile.wounds).toHaveLength(0);
	});
});

describe("a resident whose body gives out", () => {
	it("dies of its wounds where it fell, with no fire, and stays dead", () => {
		const r = createResident(1, spot, 18);
		stepResident(r, 18.3);
		r.profile.health.torso = 0;
		stepResident(r, 18.4);
		expect(r.dead).toEqual({
			at: expect.any(Number),
			cause: "wounds",
			laid: false,
		});
		expect(r.fire).toBeUndefined();
		expect(r.doing).toBe("dead");
		const where = { x: r.x, y: r.y };
		stepResident(r, 40);
		expect({ x: r.x, y: r.y }).toEqual(where);
		expect(r.doing).toBe("dead");
		expect(r.fire).toBeUndefined();
	});

	it("dies of hunger when its belly is gone on an empty stomach", () => {
		const r = createResident(1, spot, 12);
		r.profile.needs.hunger = 0;
		r.profile.health.belly = 0;
		stepResident(r, 12.1);
		expect(r.dead?.cause).toBe("hunger");
	});
});

describe("what a save keeps of a resident", () => {
	const lived = () => {
		const r = createResident(7, spot, 8);
		stepResident(r, 19);
		return r;
	};

	it("comes back the same through JSON, and goes on the same", () => {
		const r = lived();
		const back = restoreResident(
			JSON.parse(JSON.stringify(snapshotResident(r))),
		);
		expect(back).toEqual(r);
		if (!back) return;
		stepResident(r, 22);
		stepResident(back, 22);
		expect(back).toEqual(r);
	});

	it("keeps a dead resident dead", () => {
		const r = lived();
		r.profile.health.head = 0;
		stepResident(r, 19.5);
		const back = restoreResident(
			JSON.parse(JSON.stringify(snapshotResident(r))),
		);
		expect(back?.dead).toEqual(r.dead);
		if (back) stepResident(back, 30);
		expect(back?.doing).toBe("dead");
	});

	it("ignores anything that makes no sense, so the game draws it again", () => {
		const good = JSON.parse(JSON.stringify(snapshotResident(lived())));
		expect(restoreResident(undefined)).toBeUndefined();
		expect(restoreResident("resident")).toBeUndefined();
		expect(restoreResident({ ...good, x: Number.NaN })).toBeUndefined();
		expect(restoreResident({ ...good, doing: "dancing" })).toBeUndefined();
		expect(
			restoreResident({ ...good, pack: { ...good.pack, wood: -2 } }),
		).toBeUndefined();
		expect(
			restoreResident({ ...good, profile: { ...good.profile, health: {} } }),
		).toBeUndefined();
		expect(
			restoreResident({ ...good, dead: { at: 1, cause: "age", laid: true } }),
		).toBeUndefined();
		expect(restoreResident({ ...good, fireAt: { x: "a" } })).toBeUndefined();
	});
});
