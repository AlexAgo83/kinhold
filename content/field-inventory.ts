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
	shirt: { width: 2, height: 2, grams: 300, slots: ["under"] },
	cloak: { width: 2, height: 2, grams: 1800, slots: ["back"] },
	hood: { width: 2, height: 1, grams: 400, slots: ["head"] },
	gloves: { width: 1, height: 1, grams: 200, slots: ["hands"] },
};

/** The figure garment each wearable item shows while it sits in its slot. */
export const itemGarments: Readonly<Record<string, string>> = {
	gambeson: "tunic",
	braies: "trousers",
	boots: "boots",
	shirt: "shirt",
	cloak: "cloak",
	hood: "hood",
	gloves: "gloves",
};
// Free backpack cells for the garments a new character starts without.
const looseGarments = {
	gambeson: { x: 0, y: 3 },
	braies: { x: 2, y: 3 },
	boots: { x: 4, y: 3 },
};

/** The garments shown by the items equipped in their slots. */
export function wornGarments(inventory: Inventory) {
	return inventory.items.flatMap(({ kind, at }) => {
		const garment = itemGarments[kind];
		return garment && typeof at === "string" ? [garment] : [];
	});
}

/** Starting gear; a garment the character was made without starts in the backpack. */
export function startingInventory(
	worn: readonly string[] = ["tunic", "trousers", "boots"],
): Inventory {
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
		shirt: "under",
		cloak: { x: 6, y: 3 },
		hood: { x: 8, y: 3 },
		gloves: { x: 8, y: 4 },
	} satisfies Record<string, Inventory["items"][number]["at"]>;
	return {
		width: 10,
		height: 6,
		items: Object.entries(locations).map(([kind, at]) => {
			const garment = itemGarments[kind];
			const loose =
				garment && !worn.includes(garment)
					? looseGarments[kind as keyof typeof looseGarments]
					: undefined;
			return { id: kind, kind, at: loose ?? at };
		}),
	};
}
