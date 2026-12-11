import { describe, expect, it } from "vitest";
import { regionResidents } from "./region-residents";

describe("regionResidents", () => {
	it("shows nothing where the region has no spot", () => {
		expect(
			regionResidents({ hours: () => 8, site: undefined }).frame(),
		).toBeUndefined();
	});

	it("follows the clock: awake at noon, asleep by its bed at night", () => {
		let hours = 12;
		const world = regionResidents({
			hours: () => hours,
			site: { x: 10, y: 10 },
		});
		expect(world.frame()?.pose).not.toBe("lie");
		hours = 23;
		const night = world.frame();
		expect(night?.doing).toBe("sleeping");
		expect(night?.pose).toBe("lie");
		expect(night?.reason).toMatch(/night/);
	});
});
