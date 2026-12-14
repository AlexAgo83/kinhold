/** A kind without a model or picture of its own, drawn as the kind it derives from until it gets textures (docs/design/items-and-medicine.md). */
export const lookAlike: Readonly<Record<string, string>> = {
	shortCloak: "cloak",
	furMantle: "cloak",
	longTunic: "shirt",
	paddedUndershirt: "shirt",
	jerkin: "gambeson",
	brigandine: "gambeson",
	woolTrousers: "braies",
	leatherChausses: "braies",
	mittens: "gloves",
	gauntlets: "gloves",
	satchel: "pack",
	frameRucksack: "pack",
	sandals: "boots",
	mailHauberk: "gambeson",
	paddedTrousers: "braies",
	mailChausses: "braies",
	heavyBoots: "boots",
};

/** The kind whose model and picture a kind uses: itself, or the one it derives from. */
export const lookOf = (kind: string) => lookAlike[kind] ?? kind;
