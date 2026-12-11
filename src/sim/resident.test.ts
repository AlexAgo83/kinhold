import { describe, expect, it } from "vitest";
import { createResident, residentSite, stepResident } from "./resident";

const spot = { x: 50, y: 50 };

describe("resident", () => {
	it("starts by its fire's place, rested enough and warm", () => {
		const r = createResident(1, spot, 12);
		expect(Math.hypot(r.x - spot.x, r.y - spot.y)).toBeLessThan(1.5);
		expect(r.needs.warmth).toBe(70);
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

	it("picks the first fitting spot, or none", () => {
		expect(residentSite({ x: 0, y: 0 }, () => true)).toBeDefined();
		expect(residentSite({ x: 0, y: 0 }, () => false)).toBeUndefined();
		const first = residentSite({ x: 0, y: 0 }, () => true);
		expect(residentSite({ x: 0, y: 0 }, () => true)).toEqual(first);
	});
});
