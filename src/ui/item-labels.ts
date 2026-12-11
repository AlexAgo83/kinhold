import type { PlainMessage } from "./catalogs/format-message";

/** Each item kind's name, description and optional short name. */
export const itemLabels: Record<
	string,
	readonly [PlainMessage, PlainMessage, PlainMessage?]
> = {
	sword: ["sheetSword", "sheetSwordDesc", "sheetSwordShort"],
	helmet: ["sheetHelmet", "sheetHelmetDesc"],
	kettleHelmet: ["sheetKettleHelmet", "sheetKettleHelmetDesc"],
	rations: ["sheetRations", "sheetRationsDesc"],
	berries: ["sheetBerries", "sheetBerriesDesc"],
	meat: ["sheetMeat", "sheetMeatDesc"],
	cookedMeat: ["sheetCookedMeat", "sheetCookedMeatDesc"],
	hotMeal: ["sheetHotMeal", "sheetHotMealDesc"],
	venison: ["sheetVenison", "sheetVenisonDesc"],
	hide: ["sheetHide", "sheetHideDesc"],
	bone: ["sheetBone", "sheetBoneDesc"],
	bandages: ["sheetBandages", "sheetBandagesDesc"],
	herbs: ["sheetHerbs", "sheetHerbsDesc"],
	pack: ["sheetBackpack", "sheetPackDesc"],
	gambeson: ["sheetGambeson", "sheetGambesonDesc"],
	knife: ["sheetKnife", "sheetKnifeDesc"],
	braies: ["sheetBraies", "sheetBraiesDesc"],
	boots: ["sheetBoots", "sheetBootsDesc"],
	ridingBoots: ["sheetRidingBoots", "sheetRidingBootsDesc"],
	shirt: ["sheetShirt", "sheetShirtDesc"],
	cloak: ["sheetCloak", "sheetCloakDesc"],
	hood: ["sheetHood", "sheetHoodDesc"],
	gloves: ["sheetGloves", "sheetGlovesDesc"],
};
