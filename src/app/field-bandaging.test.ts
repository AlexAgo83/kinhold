import { expect, test } from "vitest";
import { itemMenuActions } from "../ui/character-sheet-model";
import { fieldCharacterSession } from "./field-character-session";

/** A member with these herbs in the pack, at work or not. */
function start(herbs: string[], working: boolean) {
	const session = fieldCharacterSession(
		null,
		10,
		undefined,
		() => 10,
		() => {},
	);
	for (const [x, id] of herbs.entries())
		session.pack.items.push({ id, kind: "herbs", at: { x, y: 5 } });
	const { inventory } = session.sheet(
		"Scout",
		() => ({ x: 0, y: 0 }),
		() => false,
		() => working,
	);
	const offered = (id: string) => {
		const item = inventory.items.find((entry) => entry.id === id);
		if (!item) throw new Error(`Missing ${id}`);
		return itemMenuActions(inventory, item).map(({ action }) => action);
	};
	return { session, inventory, offered };
}

test("three herbs are bound into a bandage at work", () => {
	const { session, inventory, offered } = start(["h1", "h2", "h3"], true);
	expect(offered("h1")).toContain("make");
	const bandages = () =>
		session.pack.items.filter(({ kind }) => kind === "bandages").length;
	const before = bandages();
	const grams = inventory.load().weight;
	expect(inventory.make("h1")).toBe(true);
	expect(session.pack.items.some(({ kind }) => kind === "herbs")).toBe(false);
	expect(bandages()).toBe(before + 1);
	expect(inventory.load().weight).toBe(grams - 150 + 200);
});

test("two herbs are not enough, and away from work nothing is bound", () => {
	const two = start(["h1", "h2"], true);
	expect(two.offered("h1")).not.toContain("make");
	expect(two.inventory.make("h1")).toBe(false);
	const idle = start(["h1", "h2", "h3"], false);
	expect(idle.offered("h1")).not.toContain("make");
});
