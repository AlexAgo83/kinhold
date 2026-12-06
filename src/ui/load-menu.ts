import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { settingButton } from "./settings-stepper";

export type MenuSave = {
	id: string;
	name?: string;
	day: number;
	hour: number;
	place: "ford" | "thistlewake";
	kind: "manual" | "automatic";
	savedAt: number | null;
};

export function saveHref(id: string) {
	return `/?region=1&load=1&slot=${encodeURIComponent(id)}`;
}

export function savePlace(
	{ formatMessage }: Translator,
	save: MenuSave,
	card: boolean,
) {
	if (save.place === "ford")
		return formatMessage(card ? "menuCardFord" : "menuPlaceFord");
	return formatMessage(card ? "regionField" : "menuPlaceValley");
}

export function relativeDate(translator: Translator, timestamp: number | null) {
	if (timestamp === null)
		return translator.formatMessage("menuUnknownSaveDate");
	const formatter = new Intl.RelativeTimeFormat(translator.locale, {
		numeric: "auto",
	});
	const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
	if (seconds >= 86400)
		return formatter.format(-Math.floor(seconds / 86400), "day");
	if (seconds >= 3600)
		return formatter.format(-Math.floor(seconds / 3600), "hour");
	if (seconds >= 60)
		return formatter.format(-Math.floor(seconds / 60), "minute");
	return formatter.format(-seconds, "second");
}

function saveCard(translator: Translator, save: MenuSave, index: number) {
	const { formatMessage } = translator;
	const link = element("a", "kf-save-card kf-paper");
	link.href = saveHref(save.id);
	link.style.setProperty("--row-delay", `${80 * index}ms`);
	const landscape = element("div", "kf-save-card__landscape");
	landscape.dataset.light =
		save.hour < 5 || save.hour >= 21
			? "night"
			: save.hour < 7 || save.hour >= 18
				? "dusk"
				: "day";
	const details = element("div", "kf-save-card__details");
	const name = element("h3", "", save.name ?? formatMessage("varn"));
	const clock = element(
		"span",
		"kf-save-card__clock",
		formatMessage("menuSavedOn", save),
	);
	clock.dataset.day = String(save.day);
	clock.dataset.hour = String(save.hour);
	const place = element("span", "", savePlace(translator, save, true));
	const stamp = element(
		"small",
		"",
		formatMessage(
			save.kind === "manual" ? "menuManualSave" : "menuAutomaticSave",
			{
				age: relativeDate(translator, save.savedAt),
			},
		),
	);
	details.append(name, clock, place, stamp);
	link.append(landscape, details);
	return link;
}

export function savesDialog(
	translator: Translator,
	saves: readonly MenuSave[],
) {
	const { formatMessage } = translator;
	const title = formatMessage("menuLoad");
	const panel = element("dialog", "kf-load");
	panel.setAttribute("aria-label", title);
	const header = element("header", "kf-load__header");
	const back = settingButton(formatMessage("menuLoadBack"), () =>
		panel.close(),
	);
	header.append(element("h2", "", title), back);
	panel.append(header);
	const grid = element("div", "kf-load__grid");
	const cards = saves.map((save, index) => saveCard(translator, save, index));
	if (cards.length) {
		grid.append(...cards);
		panel.append(grid);
	} else {
		panel.append(element("p", "", formatMessage("menuNoSave")));
	}
	return panel;
}
