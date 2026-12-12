import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";

export type NewsEntry = {
	date: string;
	title: string;
	tag:
		| "menuNewsGame"
		| "menuNewsWorld"
		| "menuNewsInterface"
		| "menuNewsSociety";
};

const collapsedCount = 5;

export function newsCard(
	translator: Translator,
	entries: readonly NewsEntry[],
) {
	if (!entries.length) return undefined;
	const { formatMessage } = translator;
	const dateFormat = new Intl.DateTimeFormat(translator.locale, {
		day: "numeric",
		month: "short",
		timeZone: "UTC",
	});
	const card = element("aside", "kf-menu__news kf-paper");
	const heading = element("h2", "", formatMessage("menuNews"));
	heading.id = "menu-news-heading";
	card.setAttribute("aria-labelledby", heading.id);

	const list = element("ul", "kf-menu__news-list");
	list.id = "menu-news-entries";
	const rows = entries.map((entry) => {
		const row = element("li");
		const date = element("time", "", dateFormat.format(new Date(entry.date)));
		date.dateTime = entry.date;
		const title = element("span", "kf-menu__news-title", entry.title);
		title.lang = "en";
		title.title = entry.title;
		row.append(
			date,
			title,
			element("span", "kf-menu__news-tag", formatMessage(entry.tag)),
		);
		return row;
	});
	list.append(...rows);

	const footer = element("div", "kf-menu__news-footer");
	footer.append(element("span", "", formatMessage("menuNewsDev")));
	const toggle = element("button", "", formatMessage("menuNewsAll"));
	toggle.type = "button";
	toggle.setAttribute("aria-controls", list.id);
	function expand(expanded: boolean) {
		card.classList.toggle("kf-menu__news--expanded", expanded);
		toggle.setAttribute("aria-expanded", String(expanded));
		toggle.textContent = formatMessage(
			expanded ? "menuNewsLess" : "menuNewsAll",
		);
		for (const row of rows.slice(collapsedCount)) row.hidden = !expanded;
		list.tabIndex = expanded ? 0 : -1;
		if (!expanded) list.scrollTop = 0;
	}
	expand(false);
	if (rows.length > collapsedCount) {
		toggle.addEventListener("click", () =>
			expand(toggle.getAttribute("aria-expanded") === "false"),
		);
		footer.append(toggle);
	}
	card.append(
		heading,
		element("p", "", formatMessage("menuNewsSub")),
		list,
		footer,
	);
	return card;
}
