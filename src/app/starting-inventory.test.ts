import { expect, test } from "vitest";
import {
	fieldItems,
	startingInventory,
	wornGarments,
} from "../../content/field-inventory";
import { canMove } from "../sim/inventory";

test("starts a character in the garments they were made with, the others packed", () => {
	// The linen shirt is always worn; the creator chooses the rest.
	// The pack is worn and the knife hangs on the belt; the sword starts in the backpack.
	expect(wornGarments(startingInventory())).toEqual([
		"pack",
		"tunic",
		"knife:tool",
		"trousers",
		"boots",
		"shirt",
	]);
	const inventory = startingInventory(["boots"]);
	expect(wornGarments(inventory)).toEqual([
		"pack",
		"knife:tool",
		"boots",
		"shirt",
	]);
	// Every packed item sits where it could be put back: no overlap and inside the grid.
	for (const item of inventory.items)
		expect(canMove(inventory, fieldItems, item.id, item.at), item.id).toBe(
			true,
		);
	expect(inventory.items.find(({ kind }) => kind === "gambeson")?.at).toEqual({
		x: 0,
		y: 3,
	});
});
