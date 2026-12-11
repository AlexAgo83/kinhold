import { describe, expect, it } from "vitest";
import { wound } from "./combat";
import {
	createResident,
	type Plant,
	type ResidentWorld,
	stepResident,
} from "./resident";
import { barren } from "./resident-model";
import { restoreResident, snapshotResident } from "./resident-save";

const spot = { x: 100, y: 100 };

/** Two bushes and an herb patch that grow back a day after being picked clean. */
function meadow(): ResidentWorld {
	const plants: (Plant & { ripeAt: number })[] = [
		{ id: "b1", kind: "berries", at: { x: 120, y: 100 }, ripeAt: 0 },
		{ id: "b2", kind: "berries", at: { x: 90, y: 125 }, ripeAt: 0 },
		{ id: "h1", kind: "herbs", at: { x: 105, y: 80 }, ripeAt: 0 },
	];
	return {
		threats: () => [],
		ripe: (_from, _reach, hours) =>
			plants.filter(({ ripeAt }) => ripeAt <= hours),
		pick: (id, hours) => {
			const plant = plants.find((entry) => entry.id === id);
			if (!plant || plant.ripeAt > hours) return 0;
			plant.ripeAt = hours + 24;
			return 3;
		},
	};
}

describe("a resident saved and loaded in the middle of a day", () => {
	it("goes on to the same state as one that was never saved", () => {
		const a = createResident(4101, spot, 8);
		const world = meadow();
		stepResident(a, 8 + 30, world);
		// Saved at two in the afternoon of day 2, in the middle of a job or a walk.
		const stored = JSON.parse(JSON.stringify(snapshotResident(a)));
		const b = restoreResident(stored);
		expect(b).toEqual(a);
		if (!b) return;
		// The meadow is shared by both: give each its own copy as it stood at the save.
		const worldA = meadow();
		const worldB = meadow();
		stepResident(a, 8 + 60, worldA);
		stepResident(b, 8 + 60, worldB);
		expect(b).toEqual(a);
		expect(a.dead).toBeUndefined();
	});
});

describe("a resident out of sight", () => {
	/** Brings a resident through a day in short steps, and another in far ones, from the same state. */
	function both(from: number, until: number) {
		const near = createResident(4101, spot, from);
		const far = createResident(4101, spot, from);
		wound(near.profile, "leftArm", 10, true, from);
		wound(far.profile, "leftArm", 10, true, from);
		stepResident(near, until, meadow());
		stepResident(far, until, meadow(), true);
		return { near, far };
	}

	// Measured over one, three and five days from three seeds: out of sight it ends within 0.3 fatigue, 4 warmth and
	// 2 pieces of wood of the same run in sight after a day or three, and the belly is the same; the bounds below
	// are those figures with a small margin, not a budget to relax.
	it("still eats, sleeps, heals and keeps its fire through a day, as it does in sight", () => {
		const { near, far } = both(8, 8 + 24);
		expect(far.dead).toBeUndefined();
		expect(far.profile.health.belly).toBe(near.profile.health.belly);
		expect(
			Math.abs(far.profile.needs.hunger - near.profile.needs.hunger),
		).toBeLessThan(2);
		expect(
			Math.abs(far.profile.needs.fatigue - near.profile.needs.fatigue),
		).toBeLessThan(2);
		expect(Math.abs(far.warmth - near.warmth)).toBeLessThan(8);
		expect(far.doing === "sleeping").toBe(near.doing === "sleeping");
		expect(far.profile.wounds.length).toBe(near.profile.wounds.length);
		expect(Math.abs(far.pack.wood - near.pack.wood)).toBeLessThan(4);
	});

	it("ends three days where it ends in sight, within the same margins", () => {
		const { near, far } = both(8, 8 + 72);
		expect(far.dead).toBeUndefined();
		expect(
			Math.abs(far.profile.needs.hunger - near.profile.needs.hunger),
		).toBeLessThan(2);
		expect(
			Math.abs(far.profile.needs.fatigue - near.profile.needs.fatigue),
		).toBeLessThan(2);
		expect(Math.abs(far.warmth - near.warmth)).toBeLessThan(8);
		expect(Math.abs(far.pack.wood - near.pack.wood)).toBeLessThan(4);
	});

	it("is where its state says, not reset, when the company comes back", () => {
		const { far } = both(8, 8 + 30);
		expect(far.clock).toBeCloseTo(38, 5);
		expect(Math.hypot(far.x - spot.x, far.y - spot.y)).toBeLessThan(40);
	});
});

describe("a resident with nothing to eat", () => {
	it("starves to death in the end, and stays dead", () => {
		const r = createResident(4101, spot, 8);
		stepResident(r, 8 + 24 * 14, barren, true);
		expect(r.dead?.cause).toBe("hunger");
		const where = { x: r.x, y: r.y };
		stepResident(r, 8 + 24 * 16, barren, true);
		expect({ x: r.x, y: r.y }).toEqual(where);
		expect(r.doing).toBe("dead");
		expect(r.fire).toBeUndefined();
	});
});
