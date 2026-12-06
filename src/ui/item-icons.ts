import { element, icon, path } from "./dom";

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

// shortcut: line pictograms stand in for items without a 3D model; replace them with rendered icons when the models exist.
const pictograms: Readonly<Record<string, string>> = {
	sword: "M12 2l1.5 3v11h-3V5zM8.5 16h7M12 16v5M10.5 21h3",
	helmet: "M4 17a8 8 0 0 1 16 0zM12 9v8M3 17h18",
	rations: "M3 9h6v6H3zM9 9h6v6H9zM15 9h6v6h-6z",
	bandages: "M4 9h16v6H4zM8 9v6M12 9v6M16 9v6",
	pack: "M7 7h10v13H7zM9 7a3 3 0 0 1 6 0M9 12h6v4H9z",
	knife: "M4 20l3-3M7 17L18 4l-1.5 9z",
};
// A plain bundle for any kind without its own picture.
const bundle = "M5 8h14v11H5zM5 8l3-4h8l3 4M10 12h4";

/** The item's picture, decorative beside its written name: a rendered icon, or a line pictogram. */
export function itemIcon(kind: string): Element[] {
	const src = icons[kind];
	if (!src) {
		const drawn = icon(24, path(pictograms[kind] ?? bundle));
		drawn.classList.add("kf-item-icon", "kf-item-icon--line");
		return [drawn];
	}
	const image = element("img", "kf-item-icon");
	image.src = src;
	image.alt = "";
	image.decoding = "async";
	return [image];
}
