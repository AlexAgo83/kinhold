import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import "./design-system";
import "./settings.css";

export type Graphics = {
	preset: "low" | "medium" | "high" | "custom";
	shadows: boolean;
	occlusion: boolean;
	bloom: boolean;
	/** Share of the planted vegetation that is drawn, 0.25 to 1. */
	vegetation: number;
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
	pause: "Space",
};
export type Settings = {
	graphics: Graphics;
	language: Translator["locale"];
	keys: KeyBindings;
};

const presets: Record<Exclude<Graphics["preset"], "custom">, Graphics> = {
	low: {
		preset: "low",
		shadows: false,
		occlusion: false,
		bloom: false,
		vegetation: 0.5,
		resolution: 0.75,
	},
	medium: {
		preset: "medium",
		shadows: true,
		occlusion: false,
		bloom: true,
		vegetation: 0.75,
		resolution: 1,
	},
	high: {
		preset: "high",
		shadows: true,
		occlusion: true,
		bloom: true,
		vegetation: 1,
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
	return {
		graphics,
		language: language === "en" || language === "fr" ? language : fallback,
		keys: { ...defaultKeys, ...stored.keys },
	};
}

function saveSettings(settings: Settings) {
	try {
		localStorage.setItem(
			key,
			JSON.stringify({ graphics: settings.graphics, keys: settings.keys }),
		);
		localStorage.setItem(languageKey, settings.language);
	} catch {
		// The choice still applies for this session.
	}
}

/** Finishes the renderer leaves out for these graphics settings. */
export function finishesOff({ shadows, occlusion, bloom }: Graphics) {
	return [
		...(shadows ? [] : ["shadows"]),
		...(occlusion ? [] : ["ssao"]),
		...(bloom ? [] : ["bloom"]),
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
async function keyLabel(code: string) {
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

/**
 * Settings dialog: graphics, controls and language. Every change is saved at once and reported
 * through `onChange`, so an open game can apply it.
 */
export function settingsDialog(
	translator: Translator,
	settings: Settings,
	onChange: (settings: Settings) => void,
	onPrivacy?: () => void,
) {
	const { formatMessage } = translator;
	const percent = new Intl.NumberFormat(translator.locale, {
		style: "percent",
	});
	const dialog = element("dialog", "kf-settings kf-paper");
	dialog.setAttribute("aria-label", formatMessage("settingsTitle"));
	const heading = element("h2", "", formatMessage("settingsTitle"));
	const change = () => {
		saveSettings(settings);
		onChange(settings);
	};

	const graphics = element("fieldset");
	graphics.append(element("legend", "", formatMessage("settingsGraphics")));
	const preset = element("select");
	for (const name of ["low", "medium", "high", "custom"] as const) {
		const option = element("option", "", formatMessage(presetNames[name]));
		option.value = name;
		preset.append(option);
	}
	const labelled = (message: PlainMessage, control: HTMLElement) => {
		const label = element("label", "kf-settings__row");
		label.append(element("span", "", formatMessage(message)), control);
		graphics.append(label);
		return control;
	};
	labelled("settingsPreset", preset);
	const toggles = (["shadows", "occlusion", "bloom"] as const).map((name) => {
		const box = element("input");
		box.type = "checkbox";
		box.dataset.setting = name;
		labelled(
			name === "shadows"
				? "settingsShadows"
				: name === "occlusion"
					? "settingsOcclusion"
					: "settingsBloom",
			box,
		);
		return box;
	});
	const ranges = (["vegetation", "resolution"] as const).map((name) => {
		const range = element("input");
		range.type = "range";
		range.min = name === "vegetation" ? "0.25" : "0.5";
		range.max = "1";
		range.step = "0.05";
		range.dataset.setting = name;
		const value = element("output");
		const pair = element("span", "kf-settings__value");
		pair.append(range, value);
		labelled(
			name === "vegetation" ? "settingsVegetation" : "settingsResolution",
			pair,
		);
		return range;
	});
	const show = () => {
		const values = settings.graphics;
		preset.value = values.preset;
		for (const box of toggles)
			box.checked = values[box.dataset.setting as "shadows"];
		for (const range of ranges) {
			const value = values[range.dataset.setting as "vegetation"];
			range.value = String(value);
			const output = range.nextElementSibling;
			if (output) output.textContent = percent.format(value);
		}
	};
	preset.addEventListener("change", () => {
		const name = preset.value as Graphics["preset"];
		if (name !== "custom") settings.graphics = { ...presets[name] };
		show();
		change();
	});
	for (const control of [...toggles, ...ranges])
		control.addEventListener("change", () => {
			const name = control.dataset.setting as keyof Graphics;
			Object.assign(settings.graphics, {
				preset: "custom",
				[name]:
					control.type === "checkbox" ? control.checked : Number(control.value),
			});
			show();
			change();
		});

	const keys = element("fieldset");
	keys.append(element("legend", "", formatMessage("settingsControls")));
	const list = element("dl", "kf-settings__keys");
	for (const action of keyActions) {
		const bind = element("button", "kf-btn kf-settings__key");
		bind.type = "button";
		const show = () =>
			void keyLabel(settings.keys[action]).then((label) => {
				bind.textContent = label;
			});
		show();
		bind.addEventListener("click", () => {
			bind.textContent = formatMessage("settingsPressKey");
			const capture = (event: KeyboardEvent) => {
				event.preventDefault();
				event.stopPropagation();
				window.removeEventListener("keydown", capture, true);
				if (event.code !== "Escape") {
					// One action per key: whoever had it before gives it up for this one's old key.
					const previous = settings.keys[action];
					for (const other of keyActions)
						if (settings.keys[other] === event.code)
							settings.keys[other] = previous;
					settings.keys[action] = event.code;
					change();
				}
				for (const node of list.querySelectorAll<HTMLButtonElement>(
					".kf-settings__key",
				))
					node.dispatchEvent(new Event("refresh"));
			};
			window.addEventListener("keydown", capture, true);
		});
		bind.addEventListener("refresh", show);
		const cell = element("dd");
		cell.append(bind);
		list.append(element("dt", "", formatMessage(keyNames[action])), cell);
	}
	for (const [action, input] of controls)
		list.append(
			element("dt", "", formatMessage(action)),
			element("dd", "", formatMessage(input)),
		);
	keys.append(list);

	const words = element("fieldset");
	words.append(element("legend", "", formatMessage("language")));
	const language = element("select");
	for (const [value, message] of [
		["fr", "french"],
		["en", "english"],
	] as const) {
		const option = element("option", "", formatMessage(message));
		option.value = value;
		language.append(option);
	}
	language.value = settings.language;
	language.addEventListener("change", () => {
		settings.language = language.value as Settings["language"];
		change();
	});
	const languageRow = element("label", "kf-settings__row");
	languageRow.append(element("span", "", formatMessage("language")), language);
	words.append(languageRow);

	const close = element(
		"button",
		"kf-btn kf-btn--primary",
		formatMessage("settingsClose"),
	);
	close.type = "button";
	close.addEventListener("click", () => dialog.close());
	dialog.append(heading, graphics, keys, words);
	if (onPrivacy) {
		const privacy = element(
			"button",
			"kf-btn",
			formatMessage("playtestNotice"),
		);
		privacy.type = "button";
		privacy.addEventListener("click", () => {
			dialog.close();
			onPrivacy();
		});
		dialog.append(privacy);
	}
	dialog.append(close);
	show();
	return dialog;
}
