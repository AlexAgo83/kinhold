import { describe, expect, it } from "vitest";
import {
	createResident,
	type Plant,
	type ResidentWorld,
	residentSite,
	stepResident,
} from "./resident";

const spot = { x: 50, y: 50 };

/** A world with one bush near the fire that gives three handfuls the first time. */
const bush = (): ResidentWorld & { picked: number } => {
	const plant: Plant = { id: "bush", at: { x: 60, y: 50 }, kind: "berries" };
	const world = {
		picked: 0,
		threats: () => [],
		ripe: () => (world.picked === 0 ? [plant] : []),
		pick: () => {
			world.picked += 1;
			return 3;
		},
	};
	return world;
};

describe("resident", () => {
	it("starts by its fire's place, rested enough, fed and warm", () => {
		const r = createResident(1, spot, 12);
		expect(Math.hypot(r.x - spot.x, r.y - spot.y)).toBeLessThan(1.5);
		expect(r.warmth).toBe(70);
		expect(r.profile.needs.hunger).toBe(70);
		expect(r.pack.rations).toBeGreaterThan(0);
		expect(r.doing).toBe("idle");
	});

	it("lights a fire at dusk and says why", () => {
		const r = createResident(1, spot, 17.9);
		stepResident(r, 18.2);
		expect(r.fire ?? r.lighting).toBeDefined();
		expect(r.reason).toMatch(/fire/);
	});

	it("goes to bed at night", () => {
		const r = createResident(1, spot, 20.5);
		stepResident(r, 21.5);
		expect(r.doing).toBe("sleeping");
	});

	it("eats a ration when hungry by day, and eats the berries it picked first", () => {
		const r = createResident(1, spot, 10);
		r.profile.needs.hunger = 50;
		stepResident(r, 10.3);
		expect(r.profile.needs.hunger).toBeGreaterThan(70);
		expect(r.pack.rations).toBe(1);
		const forager = createResident(1, spot, 10);
		forager.pack.rations = 0;
		forager.pack.wood = 20;
		forager.profile.needs.hunger = 80;
		const world = bush();
		stepResident(forager, 10.5, world);
		expect(world.picked).toBe(1);
		expect(forager.pack.berries).toBe(3);
		forager.profile.needs.hunger = 40;
		stepResident(forager, 10.8, world);
		expect(forager.pack.berries).toBeLessThan(3);
		expect(forager.profile.needs.hunger).toBeGreaterThan(55);
	});

	it("gathers wood by day when it runs low", () => {
		const r = createResident(1, spot, 10);
		r.pack.wood = 2;
		stepResident(r, 11.5);
		expect(r.pack.wood).toBeGreaterThanOrEqual(8);
	});

	it("treats a wound with herbs it carries, and the bleeding stops", () => {
		const r = createResident(1, spot, 10);
		r.pack.herbs = 1;
		r.profile.wounds.push({
			part: "leftArm",
			healsAt: 34,
			strengthFactor: 0.5,
			bleeding: true,
		});
		stepResident(r, 10.3);
		expect(r.pack.herbs).toBe(0);
		expect(r.profile.wounds[0]?.bleeding).toBe(false);
	});

	it("picks the first fitting spot, or none", () => {
		expect(residentSite({ x: 0, y: 0 }, () => true)).toBeDefined();
		expect(residentSite({ x: 0, y: 0 }, () => false)).toBeUndefined();
		const first = residentSite({ x: 0, y: 0 }, () => true);
		expect(residentSite({ x: 0, y: 0 }, () => true)).toEqual(first);
	});
});
