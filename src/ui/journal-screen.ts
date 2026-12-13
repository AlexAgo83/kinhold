import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import type { JournalEntry } from "./region-hud-panels";
import "./journal-screen.css";

const tabs = [
	["all", "journalTabAll"],
	["company", "journalTabCompany"],
	["alerts", "journalTabAlerts"],
	["world", "journalTabWorld"],
] as const;
type Tab = (typeof tabs)[number][0];

const matches = (tab: Tab, { who, alert }: JournalEntry) =>
	tab === "all" ||
	(tab === "alerts" && Boolean(alert)) ||
	(tab === "company" && Boolean(who)) ||
	(tab === "world" && !who && !alert);

/** The journal screen (J): every remembered line by day, filtered by tab; a click goes to the place. */
export function journalScreen(
	{ formatMessage }: Translator,
	go: (point: JournalEntry["point"]) => void,
) {
	const root = element("section", "kf-journal kf-paper");
	root.hidden = true;
	root.setAttribute("role", "dialog");
	root.setAttribute("aria-label", formatMessage("hudJournal"));
	const header = element("header", "kf-journal__head");
	header.append(
		element("h2", "", formatMessage("hudJournal")),
		element("small", "", formatMessage("journalScreenHint")),
	);
	const tabBar = element("div", "kf-journal__tabs");
	tabBar.setAttribute("role", "tablist");
	const list = element("div", "kf-journal__list");
	const footer = element("footer", "", formatMessage("journalScreenFooter"));
	let tab: Tab = "all";
	let history: readonly JournalEntry[] = [];
	const tabButtons = tabs.map(([id, key]) => {
		const button = element("button", "kf-journal__tab", formatMessage(key));
		button.type = "button";
		button.setAttribute("role", "tab");
		button.addEventListener("click", () => {
			tab = id;
			paint();
		});
		tabBar.append(button);
		return button;
	});

	function paint() {
		tabs.forEach(([id], index) => {
			const button = tabButtons[index];
			if (button) button.setAttribute("aria-selected", String(id === tab));
		});
		const rows: HTMLElement[] = [];
		let day = 0;
		for (const entry of history) {
			if (!matches(tab, entry)) continue;
			if (entry.day !== day) {
				day = entry.day;
				rows.push(
					element("h3", "", formatMessage("journalDay", { day: entry.day })),
				);
			}
			const row = element("button", "kf-journal__row");
			row.type = "button";
			if (entry.alert) row.dataset.alert = "true";
			const text =
				typeof entry.message === "string"
					? formatMessage(entry.message)
					: entry.message(formatMessage);
			row.append(
				element(
					"time",
					"",
					formatMessage("hudEventHour", { hour: entry.hour }),
				),
				element(
					"em",
					"",
					entry.who
						? entry.who(formatMessage)
						: formatMessage(
								entry.alert ? "journalChipAlert" : "journalChipWorld",
							),
				),
				element("span", "", text),
				element("i", "", formatMessage("journalGo")),
			);
			row.addEventListener("click", () => go(entry.point));
			rows.push(row);
		}
		if (!rows.length)
			rows.push(element("p", "", formatMessage("journalEmpty")));
		list.replaceChildren(...rows);
	}
	root.append(header, tabBar, list, footer);
	return {
		root,
		get open() {
			return !root.hidden;
		},
		/** Repaints with the history while the screen is open. */
		refresh(entries: readonly JournalEntry[]) {
			history = entries;
			if (!root.hidden) paint();
		},
		toggle(entries: readonly JournalEntry[]) {
			history = entries;
			root.hidden = !root.hidden;
			if (!root.hidden) paint();
		},
		close() {
			if (root.hidden) return false;
			root.hidden = true;
			return true;
		},
	};
}
