import { describe, expect, it } from "vitest";
import { fieldItems } from "../../content/field-inventory";
import {
	bushRegrowth,
	crop,
	type LootContainer,
} from "../../content/region-loot";
import { herbHealing, mealFood } from "../sim/resident";
import { lootPlants, regionResidents } from "./region-residents";

const plant = (
	id: string,
	kind: "bush" | "herbs",
	x: number,
): LootContainer => ({
	id,
	kind,
	offset: { x, y: 0 },
	inventory: crop(id, kind),
});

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

	it("reads the meal and herb values of the item table", () => {
		expect(mealFood.berries).toBe(fieldItems.berries?.food);
		expect(mealFood.hotMeal).toBe(fieldItems.hotMeal?.food);
		expect(herbHealing).toBe(fieldItems.herbs?.heal);
	});
});

describe("lootPlants", () => {
	const containers = [
		plant("b1", "bush", 5),
		plant("h1", "herbs", 8),
		plant("far", "bush", 400),
		{ ...plant("chest", "bush", 3), kind: "chest" as const },
	];
	const world = lootPlants(containers, { x: 100, y: 100 });

	it("offers the ripe bushes and herb patches within reach, from the region start", () => {
		const near = world.ripe({ x: 100, y: 100 }, 70, 0);
		expect(near.map(({ id }) => id).sort()).toEqual(["b1", "h1"]);
		expect(near.find(({ id }) => id === "h1")?.kind).toBe("herbs");
		expect(near.find(({ id }) => id === "b1")?.at).toEqual({ x: 105, y: 100 });
	});

	it("picks a plant clean and leaves it to grow back after a day", () => {
		expect(world.pick("b1", 10)).toBe(3);
		expect(containers[0]?.inventory.items).toHaveLength(0);
		expect(containers[0]?.regrowsAt).toBe(10 + bushRegrowth);
		expect(world.pick("b1", 11)).toBe(0);
		expect(world.ripe({ x: 100, y: 100 }, 70, 11).map(({ id }) => id)).toEqual([
			"h1",
		]);
	});
});
