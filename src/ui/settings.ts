import {
	createTranslator,
	type PlainMessage,
	type Translator,
} from "./catalogs/format-message";
import { element } from "./dom";
import "./design-system";
import type { fordPreferences } from "./ford-preferences";
import { initializeMotion, setReducedMotion } from "./motion";
import { rangeRow } from "./settings-range";
import {
	defaultSound,
	loadSound,
	type SoundLevels,
	soundControls,
} from "./settings-sound";
import { settingButton, stepper } from "./settings-stepper";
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
	sound: SoundLevels;
};

const presets: Record<Exclude<Graphics["preset"], "custom">, Graphics> = {
	low: {
		preset: "low",
		shadows: "lite",
		occlusion: false,
		bloom: false,
		depthOfField: false,
		vegetation: 0.5,
		blur: 1,
		resolution: 0.75,
	},
	medium: {
		preset: "medium",
		shadows: "full",
		occlusion: false,
		bloom: true,
		depthOfField: true,
		vegetation: 0.75,
		blur: 1,
		resolution: 1,
	},
	high: {
		preset: "high",
		shadows: "full",
		occlusion: true,
		bloom: true,
		depthOfField: true,
		vegetation: 1,
		blur: 1,
		resolution: 1,
	},
};
const presetNames = {
	low: "settingsPresetLow",
	medium: "settingsPresetMedium",
	high: "settingsPresetHigh",
	custom: "settingsPresetCustom",
} as const;
const key = "kinfall.settings";
// The Ford's own language switch already stores the language here.
const languageKey = "kinfall.ford.language";

export function loadSettings(fallback: Translator["locale"]): Settings {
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
		sound: loadSound(stored.sound),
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
	onChange: (settings: Settings) => void,
) {
	initializeMotion();
	const { formatMessage } = translator;
	const percent = new Intl.NumberFormat(translator.locale, {
		style: "percent",
	});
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
	const toggleOptions = [
		[false, formatMessage("settingsOff")],
		[true, formatMessage("settingsOn")],
	] as const;
	function choice<Value>(
		panel: HTMLElement,
		label: PlainMessage,
		options: readonly (readonly [Value, string])[],
		get: () => Value,
		set: (value: Value) => void,
		hint?: PlainMessage,
	) {
		const row = stepper(
			translator,
			label,
			options,
			get,
			(value) => {
				set(value);
				change();
			},
			hint,
		);
		refresh.push(row.update);
		panel.append(row.root);
	}
	const presetOptions = (["low", "medium", "high", "custom"] as const).map(
		(preset) => [preset, formatMessage(presetNames[preset])] as const,
	);
	let custom = { ...settings.graphics, preset: "custom" as const };
	choice(
		display,
		"settingsPreset",
		presetOptions,
		() => settings.graphics.preset,
		(value) => {
			settings.graphics = { ...(value === "custom" ? custom : presets[value]) };
		},
		"settingsQualityHint",
	);
	const scales = Array.from({ length: 16 }, (_, index) => 75 + index * 5);
	choice(
		display,
		"settingsScale",
		scales.map((value) => [value, percent.format(value / 100)]),
		() => preferences.values.scale,
		(value) => preferences.set("scale", value),
		"settingsScaleHint",
	);
	choice(
		display,
		"theme",
		[
			["system", formatMessage("settingsThemeAuto")],
			["parchment", formatMessage("settingsThemeParchment")],
			["dusk", formatMessage("settingsThemeDusk")],
		] as const,
		() => preferences.values.theme,
		(value) => preferences.set("theme", value),
		"settingsThemeHint",
	);
	choice(
		display,
		"settingsFrameLimit",
		[30, 60, 120, 0].map((value) => [
			value,
			value
				? new Intl.NumberFormat(translator.locale).format(value)
				: formatMessage("settingsFrameUnlimited"),
		]),
		() => settings.frameLimit,
		(value) => {
			settings.frameLimit = value;
		},
		"settingsFrameLimitHint",
	);
	choice(
		display,
		"settingsPerformance",
		[
			[false, formatMessage("settingsHidden")],
			[true, formatMessage("settingsShown")],
		] as const,
		() => settings.performancePanel,
		(value) => {
			settings.performancePanel = value;
		},
		"settingsPerformanceHint",
	);
	for (const [name, label, hint] of [
		["pauseOnFight", "settingsPauseOnFight", "settingsPauseOnFightHint"],
		["jumpToAttacked", "settingsJumpToAttacked", "settingsJumpToAttackedHint"],
	] as const) {
		const row = element("label", "kf-settings__row");
		const description = element("span", "kf-settings__description");
		const title = element("strong", "", formatMessage(label));
		const detail = element("small", "", formatMessage(hint));
		title.id = `label-${name}`;
		detail.id = `hint-${name}`;
		const box = element("input");
		box.type = "checkbox";
		box.setAttribute("aria-labelledby", title.id);
		box.setAttribute("aria-describedby", detail.id);
		box.addEventListener("change", () => {
			settings[name] = box.checked;
			change();
		});
		refresh.push(() => {
			box.checked = settings[name];
		});
		description.append(title, detail);
		row.append(description, box);
		display.append(row);
	}
	choice(
		display,
		"settingsAnimations",
		[
			[false, formatMessage("settingsAnimationsAll")],
			[true, formatMessage("settingsAnimationsReduced")],
		] as const,
		() => document.documentElement.hasAttribute("data-reduce-motion"),
		(value) => setReducedMotion(value),
		"settingsAnimationsHint",
	);

	const advanced = element("details", "kf-settings__advanced");
	advanced.append(element("summary", "", formatMessage("settingsAdvanced")));
	const tune = (values: Partial<Graphics>) => {
		custom = { ...settings.graphics, ...values, preset: "custom" };
		settings.graphics = custom;
	};
	choice(
		advanced,
		"settingsShadows",
		[
			["off", formatMessage("settingsShadowsOff")],
			["lite", formatMessage("settingsShadowsLite")],
			["full", formatMessage("settingsShadowsFull")],
		] as const,
		() => settings.graphics.shadows,
		(value) => tune({ shadows: value }),
		"settingsShadowsHint",
	);
	for (const [name, label] of [
		["occlusion", "settingsOcclusion"],
		["bloom", "settingsBloom"],
		["depthOfField", "settingsDepthOfField"],
	] as const)
		choice(
			advanced,
			label,
			toggleOptions,
			() => settings.graphics[name],
			(value) => tune({ [name]: value }),
		);
	for (const [name, label, min, max] of [
		["vegetation", "settingsVegetation", 0.25, 1],
		["blur", "settingsBlur", 0.25, 2],
		["resolution", "settingsResolution", 0.5, 1],
	] as const) {
		const row = rangeRow(
			formatMessage(label),
			[min, max, 0.05],
			percent.format,
			() => settings.graphics[name],
			(value) => {
				tune({ [name]: value });
				change();
			},
		);
		advanced.append(row.root);
		refresh.push(row.update);
	}
	display.append(advanced);

	const bindings = keyControls(translator, settings, dialog, change);
	input.append(bindings.list);
	refresh.push(...bindings.refresh);
	refresh.push(...soundControls(translator, settings.sound, sound, change));
	choice(
		game,
		"language",
		[
			["fr", formatMessage("french")],
			["en", formatMessage("english")],
		] as const,
		() => settings.language,
		(value) => {
			settings.language = value;
		},
	);

	const footer = element("footer", "kf-settings__footer");
	const defaults = settingButton(formatMessage("settingsDefaults"), () => {
		custom = { ...presets.high, preset: "custom" };
		settings.graphics = { ...presets.high };
		Object.assign(settings.keys, defaultKeys);
		settings.frameLimit = 60;
		settings.language = createTranslator(navigator.languages).locale;
		settings.performancePanel = false;
		settings.pauseOnFight = true;
		settings.jumpToAttacked = false;
		Object.assign(settings.sound, defaultSound);
		preferences.set("scale", 100);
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
	return dialog;
}
