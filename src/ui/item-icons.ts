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
	rope: "M3 12a4.5 3.5 0 1 0 9 0a4.5 3.5 0 1 0-9 0M6 12a1.5 1 0 1 0 3 0M12 12h9",
	waterskin: "M10 3h4v3l2 3v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9l2-3z",
	rations: "M3 9h6v6H3zM9 9h6v6H9zM15 9h6v6h-6z",
	arrows:
		"M8 4v17M12 4v17M16 4v17M6.5 6L8 3l1.5 3M10.5 6L12 3l1.5 3M14.5 6L16 3l1.5 3",
	herbs:
		"M12 21v-9M12 12C8 12 6 9 6 6c4 0 6 3 6 6zM12 12c4 0 6-3 6-6-4 0-6 3-6 6z",
	bandages: "M4 9h16v6H4zM8 9v6M12 9v6M16 9v6",
	notebook: "M7 3h10v18H7zM10 7h4M10 10h4",
	pack: "M7 7h10v13H7zM9 7a3 3 0 0 1 6 0M9 12h6v4H9z",
	knife: "M4 20l3-3M7 17L18 4l-1.5 9z",
	bow: "M7 3c7 4 7 14 0 18M7 3v18M7 12h12M17 10l2 2-2 2",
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
