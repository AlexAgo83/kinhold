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
	/** False for the old single save, which keeps its name. */
	renamable?: boolean;
};

/** What the load list can do to a saved game. */
export type SaveActions = {
	remove(id: string): boolean;
	rename(id: string, name: string): boolean;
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

function saveCard(
	translator: Translator,
	save: MenuSave,
	index: number,
	actions?: SaveActions,
) {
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
	if (!actions) return link;
	const entry = element("div", "kf-save");
	const bar = saveBar(translator, save, link, entry, actions);
	// A click opens the actions; Enter on the focused card still loads it.
	link.addEventListener("click", (event) => {
		if (event.detail === 0) return;
		event.preventDefault();
		bar.hidden = !bar.hidden;
		entry.dataset.open = String(!bar.hidden);
	});
	entry.style.setProperty("--row-delay", `${80 * index}ms`);
	entry.append(link, bar);
	return entry;
}

/** Load, rename and delete for one saved game; deleting asks first. */
function saveBar(
	{ formatMessage }: Translator,
	save: MenuSave,
	link: HTMLAnchorElement,
	entry: HTMLElement,
	actions: SaveActions,
) {
	const bar = element("div", "kf-save__actions kf-paper");
	bar.hidden = true;
	bar.setAttribute(
		"aria-label",
		formatMessage("menuSaveActions", {
			name: save.name ?? formatMessage("varn"),
		}),
	);
	bar.setAttribute("role", "group");
	const load = element("a", "kf-btn", formatMessage("menuSaveLoad"));
	load.href = link.href;
	const row = element("div", "kf-save__row");
	const back = () => {
		row.replaceChildren(...buttons);
	};
	const ask = element("p", "kf-save__ask", formatMessage("menuSaveDeleteAsk"));
	const input = element("input", "kf-save__name");
	input.maxLength = 40;
	input.value = save.name ?? "";
	input.setAttribute("aria-label", formatMessage("menuSaveNameLabel"));
	const confirmRename = settingButton(formatMessage("menuSaveRenameOk"), () => {
		if (!actions.rename(save.id, input.value)) return;
		const name = input.value.trim();
		const title = entry.querySelector("h3");
		if (title && name) title.textContent = name;
		back();
	});
	input.addEventListener("keydown", (event) => {
		if (event.key === "Enter") confirmRename.click();
		if (event.key === "Escape") {
			event.stopPropagation();
			back();
		}
	});
	const cancel = settingButton(formatMessage("menuSaveCancel"), back);
	const rename = settingButton(formatMessage("menuSaveRename"), () => {
		row.replaceChildren(input, confirmRename, cancel);
		input.focus();
		input.select();
	});
	rename.hidden = save.renamable === false;
	const remove = settingButton(formatMessage("menuSaveDelete"), () =>
		row.replaceChildren(
			ask,
			settingButton(formatMessage("menuSaveDeleteYes"), () => {
				if (actions.remove(save.id)) entry.remove();
			}),
			cancel,
		),
	);
	const buttons = [load, rename, remove];
	row.append(...buttons);
	bar.append(row);
	return bar;
}

export function savesDialog(
	translator: Translator,
	saves: readonly MenuSave[],
	/** Without actions a card simply loads its saved game. */
	actions?: SaveActions,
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
	const cards = saves.map((save, index) =>
		saveCard(translator, save, index, actions),
	);
	if (cards.length) {
		grid.append(...cards);
		panel.append(grid);
	} else {
		panel.append(element("p", "", formatMessage("menuNoSave")));
	}
	return panel;
}
