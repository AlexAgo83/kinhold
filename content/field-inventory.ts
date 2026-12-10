import type { BodyPart } from "../src/sim/field-character";
import type { Inventory, ItemDefinitions } from "../src/sim/inventory";

export const fieldItems: ItemDefinitions = {
	sword: { width: 1, height: 3, grams: 1900, slots: ["rightHand", "leftHand"] },
	helmet: { width: 2, height: 2, grams: 2300, slots: ["head"] },
	kettleHelmet: { width: 2, height: 2, grams: 2100, slots: ["head"] },
	rations: { width: 3, height: 1, grams: 1800, use: "eat" },
	berries: { width: 1, height: 1, grams: 150, use: "eat", food: 8 },
	meat: {
		width: 1,
		height: 1,
		grams: 600,
		use: "eat",
		food: 14,
		cooksInto: "cookedMeat",
	},
	cookedMeat: { width: 1, height: 1, grams: 450, use: "eat", food: 30 },
	bandages: { width: 1, height: 1, grams: 200, use: "treat" },
	herbs: {
		width: 1,
		height: 1,
		grams: 50,
		use: "treat",
		heal: 8,
		makes: { kind: "bandages", count: 3 },
	},
	pack: { width: 2, height: 3, grams: 1000, slots: ["pack"] },
	gambeson: { width: 2, height: 2, grams: 3400, slots: ["torso"] },
	knife: {
		width: 1,
		height: 2,
		grams: 300,
		slots: ["tool", "rightHand", "leftHand"],
	},
	braies: { width: 2, height: 2, grams: 900, slots: ["legs"] },
	boots: { width: 2, height: 1, grams: 1400, slots: ["feet"] },
	lacedBoots: { width: 2, height: 1, grams: 1300, slots: ["feet"] },
	ridingBoots: { width: 2, height: 2, grams: 1900, slots: ["feet"] },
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
	lacedBoots: "boots-laced",
	ridingBoots: "boots-riding",
	shirt: "shirt",
	cloak: "cloak",
	hood: "hood",
	gloves: "gloves",
	helmet: "helmet",
	kettleHelmet: "helmet-hammered",
	pack: "pack",
};
/** Points of damage each worn item takes off a blow landing on the parts it covers. */
export const itemProtection: Readonly<
	Record<string, Partial<Record<BodyPart, number>>>
> = {
	helmet: { head: 6 },
	kettleHelmet: { head: 6 },
	hood: { head: 1 },
	gambeson: { torso: 6, belly: 6, leftArm: 3, rightArm: 3 },
	shirt: { torso: 1, belly: 1 },
	cloak: { torso: 1 },
	braies: { leftLeg: 1, rightLeg: 1 },
	boots: { leftLeg: 3, rightLeg: 3 },
	lacedBoots: { leftLeg: 3, rightLeg: 3 },
	ridingBoots: { leftLeg: 4, rightLeg: 4 },
	gloves: { leftArm: 1, rightArm: 1 },
};

/** The protection of every equipped item, summed per body part. */
export function wornProtection(inventory: Inventory) {
	const total: Partial<Record<BodyPart, number>> = {};
	for (const { kind, at } of inventory.items)
		if (typeof at === "string")
			for (const [part, points] of Object.entries(itemProtection[kind] ?? {}))
				total[part as BodyPart] = (total[part as BodyPart] ?? 0) + points;
	return total;
}

/** Weapons shown sheathed on the figure while they sit in a hand or the tool slot. */
const sheathed = new Set(["sword", "knife"]);
// Free backpack cells for the garments a new character starts without.
const looseGarments = {
	gambeson: { x: 0, y: 3 },
	braies: { x: 2, y: 3 },
	boots: { x: 4, y: 3 },
};

/** The garments shown by the items equipped in their slots, and the weapons carried as `<kind>:<slot>`. */
export function wornGarments(inventory: Inventory) {
	return inventory.items.flatMap(({ kind, at }) => {
		if (typeof at !== "string") return [];
		if (sheathed.has(kind)) return [`${kind}:${at}`];
		const garment = itemGarments[kind];
		return garment ? [garment] : [];
	});
}

/** Starting gear; a garment the character was made without starts in the backpack. */
export function startingInventory(
	worn: readonly string[] = ["tunic", "trousers", "boots"],
): Inventory {
	const locations = {
		sword: { x: 0, y: 0 },
		helmet: { x: 1, y: 0 },
		rations: { x: 1, y: 2 },
		bandages: { x: 3, y: 0 },
		pack: "pack",
		gambeson: "torso",
		knife: "tool",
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
