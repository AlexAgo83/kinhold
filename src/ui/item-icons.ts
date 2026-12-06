import { element } from "./dom";

// Rendered from the figure's garment pieces by tools/animation/render_item_icons.py.
const icons: Readonly<Record<string, string>> = {
	gambeson: new URL("../../assets/ui/items/gambeson.webp", import.meta.url)
		.href,
	braies: new URL("../../assets/ui/items/braies.webp", import.meta.url).href,
	boots: new URL("../../assets/ui/items/boots.webp", import.meta.url).href,
	shirt: new URL("../../assets/ui/items/shirt.webp", import.meta.url).href,
	cloak: new URL("../../assets/ui/items/cloak.webp", import.meta.url).href,
	hood: new URL("../../assets/ui/items/hood.webp", import.meta.url).href,
	gloves: new URL("../../assets/ui/items/gloves.webp", import.meta.url).href,
};

/** The item's picture, decorative beside its written name, or nothing for items without one. */
export function itemIcon(kind: string) {
	const src = icons[kind];
	if (!src) return [];
	const image = element("img", "kf-item-icon");
	image.src = src;
	image.alt = "";
	image.decoding = "async";
	return [image];
}
