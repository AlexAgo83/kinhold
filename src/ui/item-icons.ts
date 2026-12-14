import { element, icon, path } from "./dom";

// Rendered from the figure's garment pieces and carried items by tools/animation/render_item_icons.py.
const icons: Readonly<Record<string, string>> = {
	gambeson: new URL("../../assets/ui/items/gambeson.webp", import.meta.url)
		.href,
	braies: new URL("../../assets/ui/items/braies.webp", import.meta.url).href,
	boots: new URL("../../assets/ui/items/boots.webp", import.meta.url).href,
	// Rendered from the figure's armour pieces by tools/animation/render_item_icons.py.
	mailHauberk: new URL(
		"../../assets/ui/items/mail-hauberk.webp",
		import.meta.url,
	).href,
	paddedTrousers: new URL(
		"../../assets/ui/items/padded-trousers.webp",
		import.meta.url,
	).href,
	mailChausses: new URL(
		"../../assets/ui/items/mail-chausses.webp",
		import.meta.url,
	).href,
	heavyBoots: new URL("../../assets/ui/items/heavy-boots.webp", import.meta.url)
		.href,
	shirt: new URL("../../assets/ui/items/shirt.webp", import.meta.url).href,
	cloak: new URL("../../assets/ui/items/cloak.webp", import.meta.url).href,
	hood: new URL("../../assets/ui/items/hood.webp", import.meta.url).href,
	gloves: new URL("../../assets/ui/items/gloves.webp", import.meta.url).href,
	sword: new URL("../../assets/ui/items/sword.webp", import.meta.url).href,
	knife: new URL("../../assets/ui/items/knife.webp", import.meta.url).href,
	helmet: new URL("../../assets/ui/items/helmet.webp", import.meta.url).href,
	// Rendered from the generated helmet by tools/animation/prepare_generated_helmet.py.
	kettleHelmet: new URL(
		"../../assets/ui/items/kettle-helmet.webp",
		import.meta.url,
	).href,
	// Modelled and rendered by tools/animation/build_helmet_variants.py.
	leatherCap: new URL("../../assets/ui/items/leather-cap.webp", import.meta.url)
		.href,
	mailCoif: new URL("../../assets/ui/items/mail-coif.webp", import.meta.url)
		.href,
	ironCap: new URL("../../assets/ui/items/iron-cap.webp", import.meta.url).href,
	nasalHelm: new URL("../../assets/ui/items/nasal-helm.webp", import.meta.url)
		.href,
	greatHelm: new URL("../../assets/ui/items/great-helm.webp", import.meta.url)
		.href,
	skullCrown: new URL("../../assets/ui/items/skull-crown.webp", import.meta.url)
		.href,
	// Rendered from the generated boots by tools/animation/prepare_generated_boot.py.
	ridingBoots: new URL(
		"../../assets/ui/items/riding-boots.webp",
		import.meta.url,
	).href,
	pack: new URL("../../assets/ui/items/pack.webp", import.meta.url).href,
	rations: new URL("../../assets/ui/items/rations.webp", import.meta.url).href,
	bandages: new URL("../../assets/ui/items/bandages.webp", import.meta.url)
		.href,
	// Rendered from tools/animation/game_items.py's file.
	venison: new URL("../../assets/ui/items/venison.webp", import.meta.url).href,
	hide: new URL("../../assets/ui/items/hide.webp", import.meta.url).href,
	bone: new URL("../../assets/ui/items/bone.webp", import.meta.url).href,
	// Rendered from the figure's belts by tools/animation/render_item_icons.py.
	ropeBelt: new URL("../../assets/ui/items/rope-belt.webp", import.meta.url)
		.href,
	leatherBelt: new URL(
		"../../assets/ui/items/leather-belt.webp",
		import.meta.url,
	).href,
	pouchBelt: new URL("../../assets/ui/items/pouch-belt.webp", import.meta.url)
		.href,
	roundShield: new URL(
		"../../assets/ui/items/round-shield.webp",
		import.meta.url,
	).href,
};

/** A kind without a picture of its own shows the one of the kind it derives from (copy of src/sim/item-looks.ts, held to it by src/app/item-looks.test.ts). */
export const iconLooks: Readonly<Record<string, string>> = {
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
// An item with its own rendered icon shows it; the others borrow the picture of their look.
const lookOf = (kind: string) =>
	kind in icons ? kind : (iconLooks[kind] ?? kind);

// A plain bundle for a kind without a picture, such as one a newer build added.
const bundle = "M5 8h14v11H5zM5 8l3-4h8l3 4M10 12h4";

/** The item's picture, decorative beside its written name: its rendered icon, or a line bundle. */
export function itemIcon(kind: string): Element[] {
	const src = icons[lookOf(kind)];
	if (!src) {
		const drawn = icon(24, path(bundle));
		drawn.classList.add("kf-item-icon", "kf-item-icon--line");
		return [drawn];
	}
	const image = element("img", "kf-item-icon");
	image.src = src;
	image.alt = "";
	image.decoding = "async";
	return [image];
}
