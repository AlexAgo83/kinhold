import type { Inventory, ItemDefinitions } from "../src/sim/inventory";

export const fieldItems: ItemDefinitions = {
	sword: { width: 1, height: 3, grams: 1900, slots: ["rightHand", "leftHand"] },
	helmet: { width: 2, height: 2, grams: 2300, slots: ["head"] },
	rope: { width: 2, height: 1, grams: 950 },
	waterskin: { width: 1, height: 2, grams: 1650, use: "drink" },
	rations: { width: 3, height: 1, grams: 1800, use: "eat" },
	arrows: { width: 1, height: 3, grams: 550 },
	herbs: { width: 1, height: 1, grams: 100 },
	bandages: { width: 1, height: 1, grams: 200, use: "treat" },
	notebook: { width: 1, height: 2, grams: 350 },
	pack: { width: 2, height: 3, grams: 1000, slots: ["pack"] },
	gambeson: { width: 2, height: 2, grams: 3400, slots: ["torso"] },
	knife: {
		width: 1,
		height: 2,
		grams: 300,
		slots: ["tool", "rightHand", "leftHand"],
	},
	bow: { width: 1, height: 3, grams: 1600, slots: ["rightHand", "leftHand"] },
	braies: { width: 2, height: 2, grams: 900, slots: ["legs"] },
	boots: { width: 2, height: 1, grams: 1400, slots: ["feet"] },
};

export function startingInventory(): Inventory {
	const locations = {
		sword: { x: 0, y: 0 },
		helmet: { x: 1, y: 0 },
		rope: { x: 3, y: 0 },
		waterskin: { x: 5, y: 0 },
		rations: { x: 1, y: 2 },
		arrows: { x: 9, y: 0 },
		herbs: { x: 6, y: 0 },
		bandages: { x: 7, y: 0 },
		notebook: { x: 8, y: 0 },
		pack: "pack",
		gambeson: "torso",
		knife: "tool",
		bow: "rightHand",
		braies: "legs",
		boots: "feet",
	} satisfies Record<string, Inventory["items"][number]["at"]>;
	return {
		width: 10,
		height: 6,
		items: Object.entries(locations).map(([kind, at]) => ({
			id: kind,
			kind,
			at,
		})),
	};
}
