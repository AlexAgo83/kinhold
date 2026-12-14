import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { subBiomeIds, subBiomeLegend } from "./sub-biome-legend";
import "./world-map-panel.css";

export type WorldMapActions = {
	recentre(): void;
	zoom(direction: 1 | -1): void;
	/** The dialog closed, by its button, the map key or Escape. */
	closed(): void;
};

/** What the side cards say, set by the session each time something they show changes. */
export type WorldMapInfo = {
	/** The share of the Broad walked, 0 to 1, and its words. */
	share: number;
	shareText: string;
	here: string;
	place?: { name: string; detail: string };
};

const legend = [
	["company", "worldMapLegendCompany"],
	["camera", "worldMapLegendCamera"],
	["camp", "worldMapLegendCamp"],
	["visited", "worldMapLegendVisited"],
	["heard", "worldMapLegendHeard"],
	["river", "worldMapLegendRiver"],
	["road", "worldMapLegendRoad"],
] as const satisfies readonly (readonly [string, PlainMessage])[];

/**
 * The map's dialog: the picture area with its zoom buttons and hint, and the cards beside it. The canvas is made once and
 * survives a change of language; `translate` rebuilds every word round it.
 */
export function worldMapPanel(actions: WorldMapActions) {
	const dialog = element("dialog", "kf-world-map kf-paper");
	const canvas = element("canvas", "kf-world-map__canvas");
	const stage = element("div", "kf-world-map__stage");
	let words: (info: WorldMapInfo) => void = () => {};
	dialog.addEventListener("close", actions.closed);
	document.body.append(dialog);

	function translate(translator: Translator, keyLabel: string) {
		const msg = translator.formatMessage;
		const title = element("h2", "", msg("worldMapTitle"));
		title.id = "kf-world-map-title";
		dialog.setAttribute("aria-labelledby", title.id);
		const button = (label: PlainMessage, press: () => void) => {
			const control = element("button", "kf-btn", msg(label));
			control.type = "button";
			control.addEventListener("click", press);
			return control;
		};
		const header = element("header", "kf-world-map__header");
		const close = button("worldMapClose", () => dialog.close());
		close.append(element("kbd", "kf-key", msg("hudEscapeKey")));
		header.append(title, button("worldMapRecentre", actions.recentre), close);

		const zoom = element("div", "kf-world-map__zoom");
		for (const [label, text, direction] of [
			["worldMapZoomIn", "+", 1],
			["worldMapZoomOut", "-", -1],
		] as const) {
			const control = element("button", "kf-btn", text);
			control.type = "button";
			control.setAttribute("aria-label", msg(label));
			control.title = msg(label);
			control.addEventListener("click", () => actions.zoom(direction));
			zoom.append(control);
		}
		const hint = element(
			"p",
			"kf-world-map__hint",
			msg("worldMapHint", { key: keyLabel }),
		);
		canvas.setAttribute("aria-label", msg("worldMapPicture"));
		stage.replaceChildren(canvas, zoom, hint);

		const card = (heading: PlainMessage) => {
			const section = element("section", "kf-world-map__card kf-paper");
			section.append(element("h3", "", msg(heading)));
			return section;
		};
		const explored = card("worldMapExplored");
		const share = element("p", "kf-world-map__big");
		const bar = element("div", "kf-world-map__bar");
		const fill = element("span", "");
		bar.append(fill);
		const here = element("p", "kf-world-map__note");
		explored.append(share, bar, here);
		const place = card("worldMapPlace");
		const placeName = element("p", "kf-world-map__big");
		const placeNote = element("p", "kf-world-map__note");
		place.append(placeName, placeNote);
		const key = card("worldMapLegend");
		const list = element("ul", "kf-world-map__legend");
		for (const [kind, label] of legend) {
			const item = element("li", "");
			const swatch = element("span", `kf-world-map__swatch is-${kind}`);
			swatch.setAttribute("aria-hidden", "true");
			item.append(swatch, msg(label));
			list.append(item);
		}
		key.append(list);
		const subKey = card("worldMapSubBiomes");
		const subList = element("ul", "kf-world-map__legend");
		for (const id of subBiomeIds) {
			const { ink, label } = subBiomeLegend[id];
			const item = element("li", "");
			const swatch = element("span", "kf-world-map__swatch");
			swatch.style.background = `rgb(${ink[0]}, ${ink[1]}, ${ink[2]})`;
			swatch.setAttribute("aria-hidden", "true");
			item.append(swatch, msg(label));
			subList.append(item);
		}
		subKey.append(subList);
		const cards = element("aside", "kf-world-map__cards");
		cards.append(explored, place, key, subKey);

		const body = element("div", "kf-world-map__body");
		body.append(stage, cards);
		dialog.replaceChildren(header, body);

		words = (info) => {
			share.textContent = info.shareText;
			fill.style.width = `${Math.round(info.share * 1000) / 10}%`;
			here.textContent = info.here;
			placeName.textContent = info.place?.name ?? msg("worldMapNoPlace");
			placeNote.textContent = info.place?.detail ?? "";
		};
	}

	return {
		dialog,
		canvas,
		stage,
		translate,
		update: (info: WorldMapInfo) => words(info),
		get isOpen() {
			return dialog.open;
		},
		open() {
			if (!dialog.open) dialog.showModal();
		},
		close() {
			if (dialog.open) dialog.close();
		},
	};
}
