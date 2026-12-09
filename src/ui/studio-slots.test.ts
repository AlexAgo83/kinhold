import { expect, test } from "vitest";
import { equipmentSlots, pieceKind } from "./studio-slots";

test("pieces of one kind share a slot, whatever their variant", () => {
	const slots = equipmentSlots([
		"tunic",
		"helmet",
		"helmet-kettle",
		"helmet-nasal",
		"boots",
	]);
	expect(slots.map(({ id }) => id)).toEqual(["tunic", "helmet", "boots"]);
	const helmet = slots.find(({ id }) => id === "helmet");
	expect(helmet?.choices.map(({ name }) => name)).toEqual([
		"helmet",
		"helmet-kettle",
		"helmet-nasal",
	]);
	expect(helmet?.choices.map(({ variant }) => variant)).toEqual([
		"",
		"kettle",
		"nasal",
	]);
});

test("each sheathed weapon is its own slot", () => {
	const slots = equipmentSlots(["sword:left", "knife:right", "sword:right"]);
	expect(slots.map(({ id }) => id)).toEqual([
		"sword:left",
		"knife:right",
		"sword:right",
	]);
	expect(slots.every(({ choices }) => choices.length === 1)).toBe(true);
	expect(pieceKind("sword:left")).toBe("sword");
});
