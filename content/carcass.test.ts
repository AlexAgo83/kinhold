import { expect, test } from "vitest";
import { fieldItems } from "./field-inventory";
import { carcass, carcassLife } from "./region-loot";

test("a slain dog leaves two cuts of edible meat that are gone after a day", () => {
	const body = carcass("carcass-1-20", 1, { x: 3, y: 4 }, 20);
	expect(body.kind).toBe("carcass");
	expect(body.expiresAt).toBe(20 + carcassLife);
	expect(body.inventory.items.map(({ kind }) => kind)).toEqual([
		"meat",
		"meat",
	]);
	expect(fieldItems.meat?.use).toBe("eat");
});
