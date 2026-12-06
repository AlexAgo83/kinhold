import type { PlainMessage } from "./catalogs/format-message";

/** Each item kind's name, description and optional short name. */
export const itemLabels: Record<
	string,
	readonly [PlainMessage, PlainMessage, PlainMessage?]
> = {
	sword: ["sheetSword", "sheetSwordDesc", "sheetSwordShort"],
	helmet: ["sheetHelmet", "sheetHelmetDesc"],
	rope: ["sheetRope", "sheetRopeDesc"],
	waterskin: ["sheetWaterskin", "sheetWaterskinDesc"],
	rations: ["sheetRations", "sheetRationsDesc"],
	arrows: ["sheetArrows", "sheetArrowsDesc"],
	herbs: ["sheetHerbs", "sheetHerbsDesc"],
	bandages: ["sheetBandages", "sheetBandagesDesc"],
	notebook: ["sheetNotebook", "sheetNotebookDesc"],
	pack: ["sheetBackpack", "sheetPackDesc"],
	gambeson: ["sheetGambeson", "sheetGambesonDesc"],
	knife: ["sheetKnife", "sheetKnifeDesc"],
	bow: ["sheetBow", "sheetBowDesc"],
	braies: ["sheetBraies", "sheetBraiesDesc"],
	boots: ["sheetBoots", "sheetBootsDesc"],
	shirt: ["sheetShirt", "sheetShirtDesc"],
	cloak: ["sheetCloak", "sheetCloakDesc"],
	hood: ["sheetHood", "sheetHoodDesc"],
	gloves: ["sheetGloves", "sheetGlovesDesc"],
};
