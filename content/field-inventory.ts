import type { Inventory, ItemDefinitions } from "../src/sim/inventory";

export const fieldItems: ItemDefinitions = {
	sword: { width: 1, height: 3, grams: 1900, slots: ["rightHand", "leftHand"] },
	helmet: { width: 2, height: 2, grams: 2300, slots: ["head"] },
	kettleHelmet: { width: 2, height: 2, grams: 2100, slots: ["head"] },
	leatherCap: { width: 2, height: 2, grams: 450, slots: ["head"] },
	mailCoif: { width: 2, height: 2, grams: 1600, slots: ["head"] },
	ironCap: { width: 2, height: 2, grams: 1300, slots: ["head"] },
	nasalHelm: { width: 2, height: 2, grams: 2000, slots: ["head"] },
	greatHelm: { width: 2, height: 2, grams: 3200, slots: ["head"] },
	skullCrown: { width: 2, height: 2, grams: 900, slots: ["head"] },
	rations: {
		width: 3,
		height: 1,
		grams: 1800,
		use: "eat",
		cooksInto: "hotMeal",
	},
	hotMeal: { width: 3, height: 1, grams: 1700, use: "eat", food: 45 },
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
	venison: {
		width: 1,
		height: 1,
		grams: 500,
		use: "eat",
		food: 12,
		cooksInto: "cookedMeat",
	},
	hide: { width: 2, height: 2, grams: 2500 },
	bone: { width: 2, height: 1, grams: 300 },
	roundShield: { width: 3, height: 3, grams: 4900 },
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
	ridingBoots: { width: 2, height: 2, grams: 1900, slots: ["feet"] },
	shirt: { width: 2, height: 2, grams: 300, slots: ["under"] },
	cloak: { width: 2, height: 2, grams: 1800, slots: ["back"] },
	hood: { width: 2, height: 1, grams: 400, slots: ["head"] },
	gloves: { width: 1, height: 1, grams: 200, slots: ["hands"] },
	shortCloak: { width: 2, height: 2, grams: 1200, slots: ["back"] },
	furMantle: { width: 2, height: 2, grams: 2400, slots: ["back"] },
	longTunic: { width: 2, height: 2, grams: 600, slots: ["under"] },
	paddedUndershirt: { width: 2, height: 2, grams: 800, slots: ["under"] },
	jerkin: { width: 2, height: 2, grams: 2800, slots: ["torso"] },
	brigandine: { width: 2, height: 2, grams: 4600, slots: ["torso"] },
	ropeBelt: { width: 1, height: 1, grams: 100, slots: ["belt"] },
	leatherBelt: { width: 2, height: 1, grams: 300, slots: ["belt"] },
	pouchBelt: { width: 2, height: 1, grams: 500, slots: ["belt"] },
	woolTrousers: { width: 2, height: 2, grams: 1300, slots: ["legs"] },
	leatherChausses: { width: 2, height: 2, grams: 1800, slots: ["legs"] },
	mailHauberk: { width: 2, height: 2, grams: 8200, slots: ["torso"] },
	paddedTrousers: { width: 2, height: 2, grams: 1600, slots: ["legs"] },
	mailChausses: { width: 2, height: 2, grams: 4200, slots: ["legs"] },
	heavyBoots: { width: 2, height: 1, grams: 2300, slots: ["feet"] },
	mittens: { width: 1, height: 1, grams: 100, slots: ["hands"] },
	gauntlets: { width: 1, height: 1, grams: 700, slots: ["hands"] },
	satchel: { width: 2, height: 2, grams: 500, slots: ["pack"] },
	frameRucksack: { width: 3, height: 3, grams: 1800, slots: ["pack"] },
	sandals: { width: 2, height: 1, grams: 500, slots: ["feet"] },
};

/** The figure garment each wearable item shows while it sits in its slot. */
export const itemGarments: Readonly<Record<string, string>> = {
	gambeson: "tunic",
	braies: "trousers",
	boots: "boots",
	ridingBoots: "boots-riding",
	mailHauberk: "tunic-mail",
	paddedTrousers: "trousers-padded",
	mailChausses: "trousers-mail",
	heavyBoots: "boots-heavy",
	ropeBelt: "belt-rope",
	leatherBelt: "belt-leather",
	pouchBelt: "belt-pouch",
	shirt: "shirt",
	cloak: "cloak",
	hood: "hood",
	gloves: "gloves",
	helmet: "helmet",
	kettleHelmet: "helmet-hammered",
	leatherCap: "helmet-leather",
	mailCoif: "helmet-coif",
	ironCap: "helmet-skullcap",
	nasalHelm: "helmet-crest",
	greatHelm: "helmet-great",
	skullCrown: "helmet-skull",
	pack: "pack",
};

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
