import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { saveDetail } from "./load-detail";
import { type SaveOrder, saveOrders, saveRow, sortSaves } from "./load-list";
import "./load-menu.css";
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
	/** Seconds of play in the game, when the save knows them. */
	playSeconds?: number;
	/** The initial of each member of the company. */
	members?: string[];
	/** A named place the company stood in; the region name shows without one. */
	placeName?: string;
	/** A JPEG data URL of the game when it was saved. */
	preview?: string;
	/** The save version an older game wrote, before it was upgraded. */
	fromVersion?: number;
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

const orderNames: Record<SaveOrder, PlainMessage> = {
	recent: "menuOrderRecent",
	oldest: "menuOrderOldest",
	name: "menuOrderName",
};
const orderNotes: Record<SaveOrder, PlainMessage> = {
	recent: "menuOrderRecentNote",
	oldest: "menuOrderOldestNote",
	name: "menuOrderNameNote",
};

function keyHint(key: string, label: string) {
	const hint = element("span", "kf-load__hint");
	hint.append(element("kbd", "", key), label);
	return hint;
}

/**
 * The saved games: a list on the left, the selected save on the right. Up and down choose, Enter loads,
 * F2 renames, Delete asks to delete, Escape closes.
 */
export function savesDialog(
	translator: Translator,
	saves: readonly MenuSave[],
	/** Without actions a save can only be loaded. */
	actions?: SaveActions,
) {
	const { formatMessage } = translator;
	const title = formatMessage("menuLoad");
	const panel = element("dialog", "kf-load");
	panel.setAttribute("aria-label", title);
	const header = element("header", "kf-load__header");
	const heading = element("div", "kf-load__heading");
	const summary = element("p", "kf-load__summary");
	heading.append(element("h2", "", title), summary);
	const tools = element("div", "kf-load__tools");
	let order: SaveOrder = "recent";
	const sort = settingButton("", () => {
		order =
			saveOrders[(saveOrders.indexOf(order) + 1) % saveOrders.length] ??
			"recent";
		render(selected);
	});
	sort.classList.add("kf-load__sort");
	const back = settingButton(formatMessage("menuLoadBack"), () =>
		panel.close(),
	);
	tools.append(sort, back);
	header.append(heading, tools);
	const body = element("div", "kf-load__body");
	const list = element("nav", "kf-load__list kf-paper");
	list.setAttribute("aria-label", title);
	const detailSlot = element("div", "kf-load__detail");
	body.append(list, detailSlot);
	const footer = element("footer", "kf-load__hints");
	footer.append(
		keyHint(formatMessage("menuKeyArrows"), formatMessage("menuHintChoose")),
		keyHint(formatMessage("menuKeyEnter"), formatMessage("menuSaveLoad")),
	);
	if (actions)
		footer.append(
			keyHint("F2", formatMessage("menuSaveRename")),
			keyHint(formatMessage("menuKeyDelete"), formatMessage("menuSaveDelete")),
		);
	const close = keyHint(
		formatMessage("menuKeyEscape"),
		formatMessage("menuLoadBack"),
	);
	close.classList.add("kf-load__hint--end");
	footer.append(close);
	const empty = element("div", "kf-load__empty kf-paper");
	const start = element(
		"a",
		"kf-btn kf-btn--primary",
		formatMessage("menuNewGame"),
	);
	start.href = "/?new=1";
	empty.append(
		element("h3", "", formatMessage("menuNoSave")),
		element("p", "", formatMessage("menuNoSaveNote")),
		start,
	);
	panel.append(header, body, empty, footer);

	let current = [...saves];
	let selected = current[0]?.id;
	let detail: ReturnType<typeof saveDetail> | undefined;
	const rows = () => [
		...list.querySelectorAll<HTMLAnchorElement>(".kf-save-row"),
	];

	function select(id: string | undefined, focus = false) {
		selected = id;
		for (const row of rows()) {
			const on = row.dataset.id === id;
			row.toggleAttribute("aria-current", on);
			row.tabIndex = on ? 0 : -1;
			if (on && focus) row.focus();
		}
		const save = current.find((item) => item.id === id);
		detail = save
			? saveDetail(translator, save, actions, {
					renamed(save, name) {
						current = current.map((item) =>
							item.id === save.id ? { ...item, name: name || undefined } : item,
						);
						render(save.id, true);
					},
					removed(save) {
						const index = rows().findIndex((row) => row.dataset.id === save.id);
						current = current.filter((item) => item.id !== save.id);
						const next = sortSaves(current, order, translator);
						render(next[Math.min(index, next.length - 1)]?.id, true);
					},
				})
			: undefined;
		detailSlot.replaceChildren(...(detail ? [detail.panel] : []));
	}

	function render(id: string | undefined, focus = false) {
		const sorted = sortSaves(current, order, translator);
		sort.textContent = formatMessage("menuSortBy", {
			order: formatMessage(orderNames[order]),
		});
		summary.textContent = formatMessage("menuLoadSummary", {
			count:
				sorted.length === 1
					? formatMessage("menuOneSavedGame")
					: formatMessage("menuSavedGames", { count: sorted.length }),
			order: formatMessage(orderNotes[order]),
		});
		list.replaceChildren(...sorted.map((save) => saveRow(translator, save)));
		const none = sorted.length === 0;
		panel.dataset.empty = String(none);
		body.hidden = none;
		empty.hidden = !none;
		summary.hidden = none;
		sort.hidden = none;
		const first = rows()[0];
		if (first) first.autofocus = true;
		select(sorted.some((save) => save.id === id) ? id : sorted[0]?.id, focus);
		if (none && focus) start.focus();
	}

	list.addEventListener("click", (event) => {
		const row = (event.target as Element).closest<HTMLAnchorElement>(
			".kf-save-row",
		);
		// A click selects; Enter on a focused row still loads it.
		if (!row || event.detail === 0) return;
		event.preventDefault();
		select(row.dataset.id, true);
	});
	panel.addEventListener("keydown", (event) => {
		if (event.target instanceof HTMLInputElement) return;
		const all = rows();
		const index = all.findIndex((row) => row.dataset.id === selected);
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			const step = event.key === "ArrowDown" ? 1 : -1;
			const next = all[Math.min(all.length - 1, Math.max(0, index + step))];
			if (!next) return;
			event.preventDefault();
			select(next.dataset.id, true);
		} else if (event.key === "F2" && detail) {
			event.preventDefault();
			detail.askRename();
		} else if (event.key === "Delete" && detail) {
			event.preventDefault();
			detail.askRemove();
		}
	});
	render(selected);
	return panel;
}
