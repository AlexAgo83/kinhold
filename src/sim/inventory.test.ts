import { expect, test } from "vitest";
import {
	canMove,
	carriedGrams,
	carryLimit,
	encumbrance,
	firstFit,
	type Inventory,
	type ItemDefinitions,
	itemDefinition,
	itemSize,
	looseEquipment,
	moveItem,
	rotateItem,
	sortItems,
	transferItem,
} from "./inventory";

const fieldItems: ItemDefinitions = {
	sword: { width: 1, height: 3, grams: 1900, slots: ["rightHand"] },
	helmet: { width: 2, height: 2, grams: 2300, slots: ["head"] },
	bundle: { width: 2, height: 1, grams: 950 },
	staff: { width: 1, height: 3, grams: 1600, slots: ["rightHand"] },
};

function startingInventory(): Inventory {
	return {
		width: 10,
		height: 6,
		items: [
			{ id: "sword", kind: "sword", at: { x: 0, y: 0 } },
			{ id: "helmet", kind: "helmet", at: { x: 1, y: 0 } },
			{ id: "bundle", kind: "bundle", at: { x: 3, y: 0 } },
			{ id: "staff", kind: "staff", at: "rightHand" },
		],
	};
}

test("refuses an item that overlaps another item or crosses a grid edge", () => {
	const inventory = startingInventory();
	const before = structuredClone(inventory);
	expect(moveItem(inventory, fieldItems, "helmet", { x: 0, y: 0 })).toBe(false);
	expect(moveItem(inventory, fieldItems, "helmet", { x: 9, y: 5 })).toBe(false);
	expect(moveItem(inventory, fieldItems, "helmet", { x: -1, y: 2 })).toBe(
		false,
	);
	expect(inventory).toEqual(before);
	expect(moveItem(inventory, fieldItems, "helmet", { x: 1, y: 3 })).toBe(true);
	expect(canMove(inventory, fieldItems, "helmet", { x: 2, y: 3 })).toBe(true);
});

test("rotation swaps width and height and only commits when the rotated footprint fits", () => {
	const inventory = startingInventory();
	const bundle = itemDefinition(fieldItems, "bundle");
	const original = { x: 4, y: 5 };
	const rotated = rotateItem(original);
	expect(itemSize(bundle)).toEqual({ width: 2, height: 1 });
	expect(itemSize(bundle, rotated.rotated)).toEqual({ width: 1, height: 2 });
	expect(moveItem(inventory, fieldItems, "bundle", rotated)).toBe(false);
	expect(moveItem(inventory, fieldItems, "bundle", { ...rotated, y: 4 })).toBe(
		true,
	);
	expect(inventory.items.find(({ id }) => id === "bundle")?.at).toEqual({
		x: 4,
		y: 4,
		rotated: true,
	});
});

test("equipping frees cells and unequipping requires room in the grid", () => {
	const inventory = startingInventory();
	expect(canMove(inventory, fieldItems, "helmet", "feet")).toBe(false);
	expect(canMove(inventory, fieldItems, "sword", "rightHand")).toBe(false);
	expect(canMove(inventory, fieldItems, "bundle", { x: 1, y: 0 })).toBe(false);
	expect(moveItem(inventory, fieldItems, "helmet", "head")).toBe(true);
	expect(moveItem(inventory, fieldItems, "bundle", { x: 1, y: 0 })).toBe(true);
	expect(moveItem(inventory, fieldItems, "helmet", { x: 1, y: 0 })).toBe(false);
	expect(inventory.items.find(({ id }) => id === "helmet")?.at).toBe("head");
	expect(moveItem(inventory, fieldItems, "helmet", { x: 1, y: 3 })).toBe(true);
	expect(canMove(inventory, fieldItems, "helmet", "head")).toBe(true);
});

test("carried weight includes both grid and equipment and sets an encumbrance tier", () => {
	const inventory = startingInventory();
	expect(carriedGrams(inventory, fieldItems)).toBe(6750);
	expect(moveItem(inventory, fieldItems, "helmet", "head")).toBe(true);
	expect(carriedGrams(inventory, fieldItems)).toBe(6750);
	const limit = carryLimit(10);
	expect(limit).toBe(30_000);
	expect(encumbrance(23_999, limit)).toBe("normal");
	expect(encumbrance(24_000, limit)).toBe("burdened");
	expect(encumbrance(limit, limit)).toBe("burdened");
	expect(encumbrance(limit + 1, limit)).toBe("overloaded");
});

test("transfers between inventories at a cell or the first free one, and refuses when full", () => {
	const pack = startingInventory();
	const chest: Inventory = {
		width: 3,
		height: 3,
		items: [{ id: "chest-bundle", kind: "bundle", at: { x: 0, y: 0 } }],
	};
	expect(firstFit(chest, fieldItems, "sword")).toEqual({ x: 2, y: 0 });
	expect(transferItem(pack, chest, fieldItems, "sword", { x: 1, y: 1 })).toBe(
		false,
	);
	expect(transferItem(pack, chest, fieldItems, "sword")).toBe(true);
	expect(transferItem(pack, chest, fieldItems, "helmet")).toBe(true);
	expect(chest.items.slice(1)).toEqual([
		{ id: "sword", kind: "sword", at: { x: 2, y: 0 } },
		{ id: "helmet", kind: "helmet", at: { x: 0, y: 1 } },
	]);
	expect(transferItem(pack, chest, fieldItems, "staff")).toBe(false);
	expect(pack.items.map((item) => item.id)).toEqual(["bundle", "staff"]);
	expect(
		transferItem(chest, pack, fieldItems, "chest-bundle", { x: 0, y: 4 }),
	).toBe(true);
	expect(chest.items.map((item) => item.id)).toEqual(["sword", "helmet"]);
});

test("loose equipment moves every worn item into the grid and remembers its slot", () => {
	const inventory: Inventory = {
		width: 2,
		height: 2,
		items: [
			{ id: "helmet", kind: "helmet", at: "head" },
			{ id: "sword", kind: "sword", at: "rightHand" },
			{ id: "bundle", kind: "bundle", at: { x: 0, y: 0 } },
		],
	};
	const moved = looseEquipment(inventory, fieldItems);
	expect(moved).toEqual([
		{ id: "helmet", slot: "head" },
		{ id: "sword", slot: "rightHand" },
	]);
	expect(inventory.items.every(({ at }) => typeof at !== "string")).toBe(true);
	// The grid grew by the rows the three items needed, and nothing overlaps.
	expect(inventory.height).toBeGreaterThan(2);
	for (const item of inventory.items)
		expect(canMove(inventory, fieldItems, item.id, item.at as never)).toBe(
			true,
		);
	expect(looseEquipment(inventory, fieldItems)).toEqual([]);
});

test("sorting repacks the grid largest first, keeps worn items and moves nothing when it cannot fit", () => {
	const inventory = startingInventory();
	inventory.items.push({ id: "bundle-2", kind: "bundle", at: { x: 7, y: 5 } });
	expect(sortItems(inventory, fieldItems)).toBe(true);
	expect(
		Object.fromEntries(inventory.items.map(({ id, at }) => [id, at])),
	).toEqual({
		helmet: { x: 0, y: 0 },
		sword: { x: 2, y: 0 },
		bundle: { x: 3, y: 0 },
		"bundle-2": { x: 5, y: 0 },
		staff: "rightHand",
	});
	const full: Inventory = {
		width: 2,
		height: 3,
		items: [
			{ id: "a", kind: "bundle", at: { x: 0, y: 2 } },
			{ id: "b", kind: "sword", at: { x: 0, y: 0 } },
			{ id: "c", kind: "sword", at: { x: 1, y: 0 } },
		],
	};
	expect(sortItems(full, fieldItems)).toBe(false);
	expect(full.items[0]?.at).toEqual({ x: 0, y: 2 });
});
