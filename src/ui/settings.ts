import {
	createTranslator,
	type PlainMessage,
	type Translator,
} from "./catalogs/format-message";
import { element } from "./dom";
import "./design-system";
import type { fordPreferences } from "./ford-preferences";
import { initializeMotion, setReducedMotion } from "./motion";
import {
	type CameraSettings,
	cameraControls,
	defaultCamera,
	loadCamera,
} from "./settings-camera";
import {
	loadPlaylist,
	type PlaylistControls,
	type PlaylistSettings,
	type PlaylistTrack,
	playlistControls,
} from "./settings-playlist";
import {
	displaySettings,
	gameSettings,
	presets,
	settingsSection,
} from "./settings-sections";
import {
	defaultSound,
	loadSound,
	type SoundLevels,
	soundControls,
} from "./settings-sound";
import { settingButton } from "./settings-stepper";
import "./settings.css";

export type Graphics = {
	preset: "low" | "medium" | "high" | "custom";
	/** Off, a cheaper graded shadow for small configurations, or the full cascaded shadow. */
	shadows: "off" | "lite" | "full";
	occlusion: boolean;
	bloom: boolean;
	depthOfField: boolean;
	/** Share of the planted vegetation that is drawn, 0.25 to 1. */
	vegetation: number;
	/** Strength of the depth-of-field blur, 0.25 to 2; 1 is the default. */
	blur: number;
	/** Share of the screen's pixels that are drawn, 0.5 to 1. */
	resolution: number;
};
/** Rebindable keys, as physical key codes so a layout change keeps them in place. */
const keyActions = [
	"up",
	"down",
	"left",
	"right",
	"turnLeft",
	"turnRight",
	"centre",
	"freeCamera",
	"map",
	"pause",
] as const;
type KeyBindings = Record<(typeof keyActions)[number], string>;
const defaultKeys: KeyBindings = {
	up: "KeyW",
	down: "KeyS",
	left: "KeyA",
	right: "KeyD",
	turnLeft: "KeyQ",
	turnRight: "KeyE",
	centre: "KeyF",
	freeCamera: "KeyC",
	map: "KeyM",
	pause: "Space",
};
export type Settings = {
	graphics: Graphics;
	language: Translator["locale"];
	keys: KeyBindings;
	frameLimit: number;
	performancePanel: boolean;
	/** Stop the clock at the first sighting or blow in an encounter. */
	pauseOnFight: boolean;
	jumpToAttacked: boolean;
	/** A new game starts with the player and two companions; off, with the player alone. */
	startWithThree: boolean;
	/** Developer: no hostile comes, and those about leave. */
	peaceful: boolean;
	/** Developer: a plain right click on the ground puts the lead there at once. */
	teleport: boolean;
	/** Developer: the world map shows the whole island, without the fog of war. */
	revealMap: boolean;
	sound: SoundLevels;
	playlist: PlaylistSettings;
	camera: CameraSettings;
};

const key = "kinfall.settings";
// The Ford's own language switch already stores the language here.
const languageKey = "kinfall.ford.language";

export function loadSettings(
	fallback: Translator["locale"],
	playlistTracks?: readonly PlaylistTrack[],
): Settings {
	let stored: Partial<Settings> = {};
	let language: string | null = null;
	try {
		stored = JSON.parse(localStorage.getItem(key) ?? "{}");
		language = localStorage.getItem(languageKey);
	} catch {
		// Unreadable storage: start from the defaults.
	}
	const graphics = { ...presets.high, ...stored.graphics };
	// Saves from before the three levels stored a flag.
	const shadowLevel: unknown = stored.graphics?.shadows;
	graphics.shadows =
		shadowLevel === "off" || shadowLevel === "lite" || shadowLevel === "full"
			? shadowLevel
			: shadowLevel === false
				? "off"
				: presets.high.shadows;
	return {
		graphics,
		language: language === "en" || language === "fr" ? language : fallback,
		keys: { ...defaultKeys, ...stored.keys },
		frameLimit: [0, 30, 60, 120].includes(stored.frameLimit ?? -1)
			? (stored.frameLimit ?? 60)
			: 60,
		performancePanel: stored.performancePanel === true,
		pauseOnFight: stored.pauseOnFight !== false,
		jumpToAttacked: stored.jumpToAttacked === true,
		startWithThree: stored.startWithThree === true,
		peaceful: stored.peaceful === true,
		teleport: stored.teleport === true,
		revealMap: stored.revealMap === true,
		sound: loadSound(stored.sound),
		playlist: loadPlaylist(stored.playlist, playlistTracks),
		camera: loadCamera(stored.camera),
	};
}

export function saveSettings(settings: Settings) {
	try {
		localStorage.setItem(key, JSON.stringify(settings));
		localStorage.setItem(languageKey, settings.language);
	} catch {
		// The choice still applies for this session.
	}
}

/** Finishes the renderer leaves out for these graphics settings. */
export function finishesOff({
	shadows,
	occlusion,
	bloom,
	depthOfField,
}: Graphics) {
	return [
		...(shadows === "off" ? ["shadows"] : []),
		...(shadows === "lite" ? ["shadowsLite"] : []),
		...(occlusion ? [] : ["ssao"]),
		...(bloom ? [] : ["bloom"]),
		...(depthOfField ? [] : ["dof"]),
	];
}

const keyNames: Record<(typeof keyActions)[number], PlainMessage> = {
	up: "settingsKeyUp",
	down: "settingsKeyDown",
	left: "settingsKeyLeft",
	right: "settingsKeyRight",
	turnLeft: "settingsKeyTurnLeft",
	turnRight: "settingsKeyTurnRight",
	centre: "settingsFocus",
	freeCamera: "settingsFreeCamera",
	map: "settingsMap",
	pause: "settingsPause",
};
// Mouse and fixed keys of the Ford's input layer (app/ford-input.ts).
const controls: readonly [PlainMessage, PlainMessage][] = [
	["settingsSelect", "settingsInputLeftClick"],
	["settingsOrder", "settingsInputRightClick"],
	["settingsPan", "settingsInputPanMouse"],
	["settingsTurn", "settingsInputTurnMouse"],
	["settingsZoom", "settingsInputWheel"],
	["settingsSelectAll", "settingsInputSelectAll"],
	["settingsGroups", "settingsInputGroups"],
	["settingsSpeed", "settingsInputSpeed"],
];

/** The key's label on the player's own layout when the browser can tell it, else its position. */
export async function keyLabel(code: string) {
	const keyboard = (
		navigator as Navigator & {
			keyboard?: { getLayoutMap(): Promise<Map<string, string>> };
		}
	).keyboard;
	const mapped = await keyboard
		?.getLayoutMap()
		.then((map) => map.get(code))
		.catch(() => undefined);
	return (mapped ?? code.replace(/^(Key|Digit)/, "")).toUpperCase();
}

function keyControls(
	{ formatMessage }: Translator,
	settings: Settings,
	dialog: HTMLDialogElement,
	change: () => void,
) {
	const list = element("dl", "kf-settings__keys");
	let pending: AbortController | undefined;
	let capturing: HTMLButtonElement | undefined;
	const refresh: (() => void)[] = [];
	for (const action of keyActions) {
		const label = formatMessage(keyNames[action]);
		const bind = settingButton("");
		const show = () => {
			void keyLabel(settings.keys[action]).then((value) => {
				if (capturing === bind) return;
				bind.textContent = value;
				bind.setAttribute(
					"aria-label",
					formatMessage("settingsBinding", { label, value }),
				);
			});
		};
		refresh.push(show);
		bind.addEventListener("click", () => {
			pending?.abort();
			for (const update of refresh) update();
			pending = new AbortController();
			capturing = bind;
			bind.textContent = formatMessage("settingsPressKey");
			bind.setAttribute("aria-label", formatMessage("settingsPressKey"));
			window.addEventListener(
				"keydown",
				(event) => {
					event.preventDefault();
					event.stopPropagation();
					capturing = undefined;
					if (event.code !== "Escape") {
						const previous = settings.keys[action];
						for (const other of keyActions)
							if (settings.keys[other] === event.code)
								settings.keys[other] = previous;
						settings.keys[action] = event.code;
						change();
					}
					for (const update of refresh) update();
				},
				{ capture: true, once: true, signal: pending.signal },
			);
		});
		const cell = element("dd");
		cell.append(bind);
		list.append(element("dt", "", label), cell);
	}
	for (const [action, input] of controls)
		list.append(
			element("dt", "", formatMessage(action)),
			element("dd", "", formatMessage(input)),
		);
	dialog.addEventListener("close", () => {
		pending?.abort();
		capturing = undefined;
		for (const update of refresh) update();
	});
	return { list, refresh };
}

/** Every choice is saved immediately, so the active session can apply it. */
export function settingsDialog(
	translator: Translator,
	settings: Settings,
	preferences: ReturnType<typeof fordPreferences>,
	playback: PlaylistControls,
	onChange: (settings: Settings) => void,
) {
	initializeMotion();
	const { formatMessage } = translator;
	const dialog = element("dialog", "kf-settings kf-paper");
	dialog.setAttribute("aria-label", formatMessage("settingsTitle"));
	const rail = element("div", "kf-settings__rail");
	const tabs = element("div", "kf-settings__tabs");
	tabs.setAttribute("role", "tablist");
	tabs.setAttribute("aria-label", formatMessage("settingsTitle"));
	rail.append(element("h2", "", formatMessage("settingsTitle")), tabs);
	const body = element("div", "kf-settings__body");
	const refresh: (() => void)[] = [];
	const change = () => {
		for (const update of refresh) update();
		saveSettings(settings);
		onChange(settings);
	};
	const tabsAndPanels: { button: HTMLButtonElement; panel: HTMLElement }[] = [];
	function tab(message: PlainMessage) {
		const button = settingButton(formatMessage(message));
		button.id = `tab-${message}`;
		button.setAttribute("role", "tab");
		const panel = element("section", "kf-settings__panel");
		panel.id = `panel-${message}`;
		panel.setAttribute("role", "tabpanel");
		panel.setAttribute("aria-labelledby", button.id);
		button.setAttribute("aria-controls", panel.id);
		button.addEventListener("click", () => {
			for (const tab of tabsAndPanels) {
				tab.button.setAttribute("aria-selected", String(tab.button === button));
				tab.panel.hidden = tab.button !== button;
			}
			body.scrollTop = 0;
		});
		button.setAttribute("aria-selected", String(!tabsAndPanels.length));
		panel.hidden = tabsAndPanels.length > 0;
		tabsAndPanels.push({ button, panel });
		tabs.append(button);
		body.append(panel);
		return panel;
	}

	const display = tab("settingsGraphics");
	const input = tab("settingsControls");
	const sound = tab("settingsSound");
	const game = tab("settingsGame");
	const resetCustom = displaySettings(
		display,
		translator,
		settings,
		preferences,
		change,
		refresh,
	);
	const camera = settingsSection(input, translator, "settingsCameraSection");
	refresh.push(...cameraControls(translator, settings.camera, camera, change));
	const touches = settingsSection(input, translator, "settingsKeysSection");
	const bindings = keyControls(translator, settings, dialog, change);
	touches.append(bindings.list);
	refresh.push(...bindings.refresh);
	refresh.push(...soundControls(translator, settings.sound, sound, change));
	const playlist = playlistControls(
		translator,
		settings.playlist,
		playback,
		sound,
		change,
	);
	refresh.push(playlist.refresh);
	gameSettings(game, translator, settings, change, refresh);

	const footer = element("footer", "kf-settings__footer");
	const defaults = settingButton(formatMessage("settingsDefaults"), () => {
		resetCustom();
		settings.graphics = { ...presets.high };
		Object.assign(settings.keys, defaultKeys);
		settings.frameLimit = 60;
		settings.language = createTranslator(navigator.languages).locale;
		settings.performancePanel = false;
		settings.pauseOnFight = true;
		settings.jumpToAttacked = false;
		settings.startWithThree = false;
		settings.peaceful = false;
		settings.teleport = false;
		settings.revealMap = false;
		Object.assign(settings.sound, defaultSound);
		Object.assign(settings.playlist, loadPlaylist());
		Object.assign(settings.camera, defaultCamera);
		preferences.set("scale", 75);
		preferences.set("theme", "system");
		setReducedMotion(false);
		change();
	});
	const close = settingButton(formatMessage("settingsClose"), () =>
		dialog.close(),
	);
	close.classList.add("kf-btn--primary");
	footer.append(defaults, close);
	dialog.append(rail, body, footer);
	for (const update of refresh) update();
	// Preferences can change while the dialog is closed (the home theme buttons,
	// the game clock), so every control is read again each time it opens.
	const open = dialog.showModal.bind(dialog);
	let unwatch: (() => void) | undefined;
	dialog.showModal = () => {
		if (dialog.open) return;
		for (const update of refresh) update();
		open();
		unwatch = playlist.watch();
	};
	dialog.addEventListener("close", () => {
		unwatch?.();
		playlist.stopPreview();
	});
	return dialog;
}
