import { changelog } from "./.cache/changelog.generated.js";
import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import type { fordPreferences } from "./ford-preferences";
import {
	type MenuSave,
	type SaveActions,
	saveHref,
	savePlace,
	savesDialog,
} from "./load-menu";
import "./main-menu.css";
import { newsCard } from "./news-card";
import { type Settings, saveSettings, settingsDialog } from "./settings";
import type { PlaylistControls } from "./settings-playlist";
import { settingButton } from "./settings-stepper";
import { type UpdateControls, updateNotice } from "./update-notice";

function menuLink(text: string, href: string) {
	const link = element("a", "kf-btn kf-menu__item", text);
	link.href = href;
	return link;
}

export function mountMainMenu(
	translator: Translator,
	version: string,
	settings: Settings,
	preferences: ReturnType<typeof fordPreferences>,
	saves: readonly MenuSave[],
	saveActions: SaveActions,
	playback: PlaylistControls,
	updates?: UpdateControls,
	/** Applies changes to music and volume at once. */
	soundChanged?: () => void,
	beforeLeave?: () => void,
) {
	const { formatMessage } = translator;
	document.title = formatMessage("menuGameName");
	document.documentElement.lang = translator.locale;
	const root = element("main", "kf-menu");
	const art = element("div", "kf-menu__art");
	const main = element("div", "kf-menu__content");
	const heading = element("header", "kf-menu__heading");
	heading.append(
		element("h1", "kf-menu__title", formatMessage("menuGameName")),
	);
	const nav = element("nav", "kf-menu__list kf-paper");
	nav.setAttribute("aria-label", formatMessage("menuGameName"));
	const load = savesDialog(translator, saves, saveActions);
	const settingsPanel = settingsDialog(
		translator,
		settings,
		preferences,
		playback,
		() => {
			if (settings.language !== translator.locale) {
				beforeLeave?.();
				location.reload();
			}
			updateTheme();
			soundChanged?.();
		},
	);
	const withNote = <Row extends HTMLElement>(row: Row, note: string) => {
		row.append(element("span", "kf-menu__reason", note));
		return row;
	};
	const start = menuLink(formatMessage("menuNewGame"), "/?new=1");
	const latest = saves[0];
	const action = latest
		? withNote(
				menuLink(formatMessage("menuContinue"), saveHref(latest.id)),
				formatMessage("menuContinueNote", {
					name: latest.name ?? formatMessage("varn"),
					day: latest.day,
					hour: latest.hour,
					place: savePlace(translator, latest, false),
				}),
			)
		: start;
	action.classList.add("kf-btn--primary", "kf-menu__action");
	if (latest) nav.append(action);
	const loadRow = settingButton(formatMessage("menuLoad"), () =>
		load.showModal(),
	);
	loadRow.classList.add("kf-menu__item");
	const multiplayer = settingButton(formatMessage("menuMultiplayer"));
	multiplayer.classList.add("kf-menu__item");
	multiplayer.disabled = true;
	nav.append(
		start,
		withNote(
			loadRow,
			saves.length === 1
				? formatMessage("menuOneSave")
				: formatMessage("menuSaveCount", { count: saves.length }),
		),
		withNote(
			menuLink(formatMessage("menuStudio"), "/?viewer=1"),
			formatMessage("menuStudioNote"),
		),
		withNote(multiplayer, formatMessage("menuLater")),
	);

	const farewell = element(
		"p",
		"kf-menu__farewell kf-paper",
		formatMessage("menuClosed"),
	);
	farewell.hidden = true;
	const utilities = element("div", "kf-menu__utilities");
	function utility(
		label: PlainMessage,
		symbol: PlainMessage,
		press: () => void,
	) {
		const button = settingButton(formatMessage(label), press);
		const icon = element("span", "", formatMessage(symbol));
		icon.setAttribute("aria-hidden", "true");
		button.prepend(icon);
		return button;
	}
	utilities.append(
		utility("menuSettings", "menuGear", () => settingsPanel.showModal()),
		utility("menuQuit", "menuExit", () => {
			window.close();
			nav.hidden = true;
			farewell.hidden = false;
		}),
	);
	nav.append(utilities);
	nav.append(updateNotice(translator, updates).root);
	main.append(heading, nav, farewell);

	const footer = element("footer", "kf-menu__footer");
	const language = settingButton(
		formatMessage(settings.language === "fr" ? "french" : "english"),
		() => {
			settings.language = settings.language === "fr" ? "en" : "fr";
			saveSettings(settings);
			beforeLeave?.();
			location.reload();
		},
	);
	const theme = settingButton("", () => {
		const dusk = document.documentElement.dataset.theme === "dusk";
		preferences.set("theme", dusk ? "parchment" : "dusk");
		updateTheme();
	});
	function updateTheme() {
		const dusk = document.documentElement.dataset.theme === "dusk";
		theme.textContent = formatMessage(dusk ? "menuSun" : "menuMoon");
		const label = formatMessage(
			dusk ? "settingsThemeParchment" : "settingsThemeDusk",
		);
		theme.title = label;
		theme.setAttribute("aria-label", label);
	}
	updateTheme();
	matchMedia("(prefers-color-scheme: dark)").addEventListener(
		"change",
		updateTheme,
	);
	const footerControls = element("div", "kf-menu__footer-controls");
	footerControls.append(language, theme);
	const dock = element("div", "kf-menu__dock");
	const news = newsCard(translator, changelog);
	if (news) dock.append(news);
	dock.append(footerControls);
	footer.append(
		element("span", "", formatMessage("version", { version })),
		element("span", "", formatMessage("menuKeys")),
		dock,
	);
	root.append(art, main, footer, load, settingsPanel);
	document.body.append(root);
	document.addEventListener("keydown", (event) => {
		if (
			event.key === "Enter" &&
			document.activeElement === document.body &&
			!nav.hidden &&
			!load.open &&
			!settingsPanel.open
		) {
			event.preventDefault();
			beforeLeave?.();
			location.href = action.href;
		}
	});
	return root;
}
