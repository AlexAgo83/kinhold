import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import "./design-system";
import "./main-menu.css";
import { type Settings, settingsDialog } from "./settings";

type Entry = {
	label: PlainMessage;
	href?: string;
	onPress?: () => void;
	disabledReason?: PlainMessage;
	note?: string;
};

/**
 * The game's front screen over the title illustration: new game, load, multiplayer (later),
 * Studio, settings and quit.
 */
export function mountMainMenu(
	translator: Translator,
	version: string,
	settings: Settings,
	onSettings: (settings: Settings) => void,
	saved?: { version: 1 | 2; day: number; hour: number },
) {
	const { formatMessage } = translator;
	document.title = formatMessage("menuGameName");
	document.documentElement.lang = translator.locale;
	const root = element("main", "kf-menu");
	const art = element("img", "kf-menu__art");
	art.src = new URL("../../docs/media/title.jpg", import.meta.url).href;
	// The illustration carries the game's name; the heading keeps it for assistive technology.
	art.alt = "";
	const title = element("h1", "kf-menu__title", formatMessage("menuGameName"));
	const dialog = settingsDialog(translator, settings, onSettings);
	const farewell = element(
		"p",
		"kf-menu__farewell",
		formatMessage("menuClosed"),
	);
	farewell.hidden = true;
	const entries: Entry[] = [
		{ label: "menuNewGame", href: "/?new=1" },
		saved
			? {
					label: "menuLoad",
					href: saved.version === 2 ? "/?region=1&load=1" : "/?ford=1&load=1",
					note: formatMessage("menuSavedOn", saved),
				}
			: { label: "menuLoad", disabledReason: "menuNoSave" },
		{ label: "menuMultiplayer", disabledReason: "menuLater" },
		{ label: "menuStudio", href: "/?viewer=1" },
		{ label: "menuSettings", onPress: () => dialog.showModal() },
		{
			label: "menuQuit",
			onPress: () => {
				// A browser only lets a script close a tab it opened itself: say goodbye otherwise.
				window.close();
				nav.hidden = true;
				farewell.hidden = false;
			},
		},
	];
	const nav = element("nav", "kf-menu__list kf-paper");
	nav.setAttribute("aria-label", formatMessage("menuGameName"));
	for (const entry of entries) {
		const text = formatMessage(entry.label);
		let item: HTMLElement;
		if (entry.href) {
			const link = element("a", "kf-btn kf-menu__item", text);
			link.href = entry.href;
			if (entry.note)
				link.append(element("span", "kf-menu__reason", entry.note));
			item = link;
		} else {
			const button = element("button", "kf-btn kf-menu__item", text);
			button.type = "button";
			if (entry.onPress) button.addEventListener("click", entry.onPress);
			if (entry.disabledReason) {
				button.disabled = true;
				const reason = element(
					"span",
					"kf-menu__reason",
					formatMessage(entry.disabledReason),
				);
				button.append(reason);
			}
			item = button;
		}
		nav.append(item);
	}
	nav.firstElementChild?.classList.add("kf-btn--primary");
	const footer = element(
		"p",
		"kf-menu__version",
		formatMessage("version", { version }),
	);
	root.append(art, title, nav, farewell, footer, dialog);
	document.body.append(root);
	(nav.firstElementChild as HTMLElement | null)?.focus();
	return root;
}
