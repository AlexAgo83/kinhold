import { button } from "./button";
import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element, uiId } from "./dom";
import type { FordPreferences } from "./ford-preferences";
import { motionSetting } from "./motion";
import { panel } from "./panel";

export function fordSettings(
	translator: Translator,
	preferences: FordPreferences,
	onLanguage: () => void,
	onAutomatic: (value: boolean) => void,
	onHints: (value: boolean) => void,
	onOpen: () => void,
	onPrivacy?: () => void,
) {
	const { formatMessage, locale } = translator;
	const { values } = preferences;
	const dialog = element("dialog", "kf-ford-settings");
	const close = button(translator, {
		label: "fordCloseSettings",
		primary: true,
		onPress: () => dialog.close(),
	});
	const scale = element("input");
	scale.type = "range";
	scale.min = "80";
	scale.max = "150";
	scale.step = "5";
	scale.value = String(values.scale);
	const percent = new Intl.NumberFormat(locale, { style: "percent" });
	const reading = element("output");
	scale.id = uiId();
	reading.htmlFor = scale.id;
	reading.textContent = percent.format(values.scale / 100);
	scale.addEventListener("input", () => {
		preferences.set("scale", scale.valueAsNumber);
		reading.textContent = percent.format(values.scale / 100);
	});
	const scaleLabel = element(
		"label",
		"kf-ford-scale",
		formatMessage("fordScale"),
	);
	scaleLabel.htmlFor = scale.id;
	scaleLabel.append(reading, scale);

	const language = select(
		"fordLanguage",
		[
			["en", "fordEnglish"],
			["fr", "fordFrench"],
		],
		values.language,
		(value) => {
			preferences.set("language", value);
			onLanguage();
		},
	);
	const theme = select(
		"fordTheme",
		[
			["system", "fordSystemTheme"],
			["parchment", "fordParchment"],
			["dusk", "fordDusk"],
		],
		values.theme,
		(value) => preferences.set("theme", value),
	);
	const settings = panel(translator, {
		title: "fordSettings",
		dismissible: false,
		rows: [
			language,
			theme,
			scaleLabel,
			check("ferryHints", values.hints, (value) => {
				preferences.set("hints", value);
				onHints(value);
			}),
			check("fordAutomatic", values.automatic, (value) => {
				preferences.set("automatic", value);
				onAutomatic(value);
			}),
			motionSetting(translator),
		],
		actions: onPrivacy
			? [
					button(translator, {
						label: "playtestNotice",
						onPress() {
							dialog.close();
							onPrivacy();
						},
					}),
					close,
				]
			: [close],
	});
	dialog.setAttribute(
		"aria-labelledby",
		settings.root.getAttribute("aria-labelledby") ?? "",
	);
	dialog.append(settings.root);
	const trigger = button(translator, {
		label: "fordSettings",
		onPress() {
			onOpen();
			open();
		},
	});
	trigger.control.setAttribute("aria-haspopup", "dialog");

	function open() {
		settings.open();
		dialog.showModal();
		language.querySelector("select")?.focus();
	}
	dialog.addEventListener(
		"close",
		() =>
			!document.querySelector("dialog[open]") &&
			trigger.control.focus({ preventScroll: true }),
	);
	dialog.addEventListener(
		"keydown",
		(event) => {
			if (event.key === "Escape") {
				event.preventDefault();
				dialog.close();
			}
		},
		{ capture: true },
	);

	function check(
		label: PlainMessage,
		value: boolean,
		change: (value: boolean) => void,
	) {
		const row = element("label", "kf-ford-check");
		const input = element("input");
		input.type = "checkbox";
		input.checked = value;
		input.addEventListener("change", () => change(input.checked));
		row.append(input, formatMessage(label));
		return row;
	}

	function select<Value extends string>(
		label: PlainMessage,
		options: readonly (readonly [Value, PlainMessage])[],
		value: Value,
		change: (value: Value) => void,
	) {
		const row = element("label", "", formatMessage(label));
		const control = element("select");
		for (const [key, message] of options)
			control.add(new Option(formatMessage(message), key));
		control.value = value;
		control.addEventListener("change", () => {
			const choice = options.find(([key]) => key === control.value);
			if (choice) change(choice[0]);
		});
		row.append(control);
		return row;
	}

	return { dialog, trigger: trigger.root, open };
}
