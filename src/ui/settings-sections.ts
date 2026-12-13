import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import type { fordPreferences } from "./ford-preferences";
import { setReducedMotion } from "./motion";
import type { Graphics, Settings } from "./settings";
import { rangeRow } from "./settings-range";
import { stepper } from "./settings-stepper";

export const presets: Record<
	Exclude<Graphics["preset"], "custom">,
	Graphics
> = {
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
export function settingsSection(
	panel: HTMLElement,
	translator: Translator,
	title: PlainMessage,
) {
	const section = element("section", "kf-settings__section");
	section.append(element("h3", "", translator.formatMessage(title)));
	panel.append(section);
	return section;
}

function sectionChoice(
	translator: Translator,
	change: () => void,
	refresh: (() => void)[],
) {
	return function choice<Value>(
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
	};
}

export function displaySettings(
	panel: HTMLElement,
	translator: Translator,
	settings: Settings,
	preferences: ReturnType<typeof fordPreferences>,
	change: () => void,
	refresh: (() => void)[],
) {
	const { formatMessage } = translator;
	const percent = new Intl.NumberFormat(translator.locale, {
		style: "percent",
	});
	const choice = sectionChoice(translator, change, refresh);
	const toggleOptions = [
		[false, formatMessage("settingsOff")],
		[true, formatMessage("settingsOn")],
	] as const;
	const presetOptions = (["low", "medium", "high", "custom"] as const).map(
		(preset) => [preset, formatMessage(presetNames[preset])] as const,
	);
	let custom = { ...settings.graphics, preset: "custom" as const };
	const tune = (values: Partial<Graphics>) => {
		custom = { ...settings.graphics, ...values, preset: "custom" };
		settings.graphics = custom;
	};

	function slider(
		section: HTMLElement,
		name: "resolution" | "blur" | "vegetation",
		label: PlainMessage,
		min: number,
		max: number,
	) {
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
		if (name === "blur") row.root.classList.add("kf-settings__row--nested");
		section.append(row.root);
		refresh.push(row.update);
	}

	const image = settingsSection(panel, translator, "settingsImageSection");
	choice(
		image,
		"settingsPreset",
		presetOptions,
		() => settings.graphics.preset,
		(value) => {
			settings.graphics = { ...(value === "custom" ? custom : presets[value]) };
		},
		"settingsQualityHint",
	);
	slider(image, "resolution", "settingsResolution", 0.5, 1);
	choice(
		image,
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
	choice(
		image,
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

	const effects = settingsSection(panel, translator, "settingsEffectsSection");
	for (const [name, label] of [
		["occlusion", "settingsOcclusion"],
		["bloom", "settingsBloom"],
		["depthOfField", "settingsDepthOfField"],
	] as const)
		choice(
			effects,
			label,
			toggleOptions,
			() => settings.graphics[name],
			(value) => tune({ [name]: value }),
		);
	slider(effects, "blur", "settingsBlur", 0.25, 2);

	const world = settingsSection(panel, translator, "settingsWorldSection");
	slider(world, "vegetation", "settingsVegetation", 0.25, 1);

	const ui = settingsSection(panel, translator, "settingsInterfaceSection");
	const scales = Array.from({ length: 16 }, (_, index) => 75 + index * 5);
	choice(
		ui,
		"settingsScale",
		scales.map((value) => [value, percent.format(value / 100)]),
		() => preferences.values.scale,
		(value) => preferences.set("scale", value),
		"settingsScaleHint",
	);
	choice(
		ui,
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
		ui,
		"settingsAnimations",
		[
			[false, formatMessage("settingsAnimationsAll")],
			[true, formatMessage("settingsAnimationsReduced")],
		] as const,
		() => document.documentElement.hasAttribute("data-reduce-motion"),
		(value) => setReducedMotion(value),
		"settingsAnimationsHint",
	);

	const diagnostic = settingsSection(
		panel,
		translator,
		"settingsDiagnosticSection",
	);
	choice(
		diagnostic,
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
	return () => {
		custom = { ...presets.high, preset: "custom" };
	};
}

export function gameSettings(
	panel: HTMLElement,
	translator: Translator,
	settings: Settings,
	change: () => void,
	refresh: (() => void)[],
) {
	const { formatMessage } = translator;
	const choice = sectionChoice(translator, change, refresh);
	const general = settingsSection(panel, translator, "settingsGeneralSection");
	choice(
		general,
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

	const toggle = (
		section: HTMLElement,
		name:
			| "pauseOnFight"
			| "jumpToAttacked"
			| "startWithThree"
			| "peaceful"
			| "teleport"
			| "revealMap",
		label: Parameters<typeof formatMessage>[0],
		hint: Parameters<typeof formatMessage>[0],
	) => {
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
		section.append(row);
	};
	toggle(
		general,
		"startWithThree",
		"settingsStartWithThree",
		"settingsStartWithThreeHint",
	);

	const combat = settingsSection(panel, translator, "settingsCombatSection");
	toggle(
		combat,
		"pauseOnFight",
		"settingsPauseOnFight",
		"settingsPauseOnFightHint",
	);
	toggle(
		combat,
		"jumpToAttacked",
		"settingsJumpToAttacked",
		"settingsJumpToAttackedHint",
	);
	const developer = settingsSection(
		panel,
		translator,
		"settingsDeveloperSection",
	);
	toggle(developer, "peaceful", "settingsPeaceful", "settingsPeacefulHint");
	toggle(developer, "teleport", "settingsTeleport", "settingsTeleportHint");
	toggle(developer, "revealMap", "settingsRevealMap", "settingsRevealMapHint");
}
