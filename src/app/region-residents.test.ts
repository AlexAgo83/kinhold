import { describe, expect, it } from "vitest";
import { fieldItems } from "../../content/field-inventory";
import {
	bushRegrowth,
	crop,
	type LootContainer,
} from "../../content/region-loot";
import { herbHealing, mealFood } from "../sim/resident";
import {
	inspectedResident,
	lootPlants,
	regionResidents,
} from "./region-residents";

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

describe("regionResidents views", () => {
	it("gives one view per resident of the camp, each with its own name and place", () => {
		const camp = regionResidents({
			hours: () => 12,
			site: { x: 50, y: 50 },
			size: 5,
		});
		const views = camp.frames();
		expect(views).toHaveLength(5);
		expect(views.map((view) => view.index)).toEqual([0, 1, 2, 3, 4]);
		expect(new Set(views.map((view) => view.name)).size).toBe(5);
		expect(
			new Set(views.map((view) => `${view.bed.x},${view.bed.y}`)).size,
		).toBe(5);
		expect(camp.frame()).toEqual(views[0]);
	});

	it("tells the journal once when a resident starves and when it dies, with its name", () => {
		let hours = 12;
		const starving: number[] = [];
		const died: { name: number; cause: string }[] = [];
		const base = regionResidents({
			hours: () => hours,
			site: { x: 50, y: 50 },
			size: 2,
		});
		const stored = JSON.parse(JSON.stringify(base.snapshot()));
		stored.residents[1].profile.needs.hunger = 10;
		stored.residents[1].pack = { wood: 20, berries: 0, herbs: 0, rations: 0 };
		const camp = regionResidents({
			hours: () => hours,
			site: { x: 50, y: 50 },
			saved: stored,
			starving: (name) => starving.push(name),
			died: (_at, _items, _index, name, cause) => died.push({ name, cause }),
		});
		hours = 12.1;
		camp.frames();
		hours = 12.2;
		camp.frames();
		expect(starving).toEqual([stored.residents[1].name]);
		stored.residents[0].profile.health.torso = 0;
		const dying = regionResidents({
			hours: () => hours,
			site: { x: 50, y: 50 },
			saved: stored,
			died: (_at, _items, _index, name, cause) => died.push({ name, cause }),
		});
		hours = 12.4;
		dying.frames();
		dying.frames();
		expect(died).toHaveLength(1);
		expect(died[0]?.name).toBe(stored.residents[0].name);
	});
});

describe("inspectedResident", () => {
	it("tells the card about every resident of the camp, with its own name and needs", () => {
		const camp = regionResidents({
			hours: () => 12,
			site: { x: 50, y: 50 },
			size: 4,
		});
		const cards = camp.frames().map(inspectedResident);
		expect(cards.map(({ index }) => index)).toEqual([0, 1, 2, 3]);
		expect(new Set(cards.map(({ name }) => name)).size).toBe(4);
		for (const card of cards) {
			expect(card.hunger).toBeGreaterThan(0);
			expect(card.cold).toBe(false);
		}
	});
});
