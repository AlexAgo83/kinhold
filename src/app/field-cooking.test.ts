import { expect, test } from "vitest";
import { itemMenuActions } from "../ui/character-sheet-model";
import { fieldCharacterSession } from "./field-character-session";

test("raw meat is cooked at work: it turns into cooked meat and feeds more", () => {
	const session = fieldCharacterSession(
		null,
		10,
		undefined,
		() => 10,
		() => {},
	);
	session.pack.items.push({ id: "meat", kind: "meat", at: { x: 9, y: 5 } });
	let working = false;
	const { inventory } = session.sheet(
		"Scout",
		() => ({ x: 0, y: 0 }),
		() => false,
		() => working,
	);
	const offered = () => {
		const item = inventory.items.find((entry) => entry.id === "meat");
		if (!item) throw new Error("Missing meat");
		return itemMenuActions(inventory, item).map(({ action }) => action);
	};
	// Away from work there is no fire to cook on.
	expect(offered()).toEqual(["use", "drop"]);
	working = true;
	expect(offered()).toEqual(["use", "cook", "drop"]);
	const grams = inventory.load().weight;
	expect(inventory.cook("meat")).toBe(true);
	expect(inventory.items.find(({ id }) => id === "meat")?.kind).toBe(
		"cookedMeat",
	);
	expect(inventory.load().weight).toBe(grams - 150);
	// Cooked meat cannot be cooked again.
	expect(offered()).toEqual(["use", "drop"]);
	expect(inventory.cook("meat")).toBe(false);
	session.needs().hunger = 50;
	expect(inventory.use("meat")).toBe(true);
	expect(session.needs().hunger).toBe(80);
});
