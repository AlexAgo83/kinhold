import { expect, test } from "vitest";
import { fieldItems } from "./field-inventory";
import {
	carcass,
	carcassLife,
	deerYield,
	gameCarcass,
	gameLife,
	skinCarcass,
} from "./region-loot";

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

test("a slain deer lies whole for three days, and skinned gives venison, a hide and a bone on the same clock", () => {
	const body = gameCarcass("carcass-2-10", 2, { x: 1, y: 2 }, 10);
	expect(body.skin).toBe(true);
	expect(body.inventory.items).toEqual([]);
	expect(body.expiresAt).toBe(10 + gameLife);
	const cut = skinCarcass(body);
	expect(cut.skin).toBeUndefined();
	expect(cut.id).toBe(body.id);
	expect(cut.expiresAt).toBe(body.expiresAt);
	expect(cut.inventory.items.map(({ kind }) => kind)).toEqual([...deerYield]);
	// Every cut fits on the body's own grid without overlapping.
	expect(
		new Set(cut.inventory.items.map(({ at }) => JSON.stringify(at))).size,
	).toBe(deerYield.length);
});

test("a skinned deer feeds two people for a day: about 48 food, with its hide and a bone", () => {
	const food = deerYield.reduce(
		(sum, kind) => sum + (fieldItems[kind]?.food ?? 0),
		0,
	);
	expect(food).toBe(48);
	expect(deerYield).toContain("hide");
	expect(deerYield).toContain("bone");
});
