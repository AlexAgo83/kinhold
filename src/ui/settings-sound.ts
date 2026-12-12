import type { Translator } from "./catalogs/format-message";
import { rangeRow } from "./settings-range";
import { settingsSection } from "./settings-sections";
import { stepper } from "./settings-stepper";

/** Volumes from 0 to 1, and whether sound keeps playing while the game is hidden. */
export type SoundLevels = {
	master: number;
	music: number;
	ambience: number;
	effects: number;
	background: boolean;
};
export const defaultSound: SoundLevels = {
	master: 0.4,
	music: 0.6,
	ambience: 0.4,
	effects: 0.8,
	background: false,
};
const volume = (value: unknown, fallback: number) =>
	typeof value === "number" && value >= 0 && value <= 1 ? value : fallback;

/** Reads stored sound settings, keeping the defaults for anything missing or out of range. */
export const loadSound = (stored?: Partial<SoundLevels>): SoundLevels => ({
	master: volume(stored?.master, defaultSound.master),
	music: volume(stored?.music, defaultSound.music),
	ambience: volume(stored?.ambience, defaultSound.ambience),
	effects: volume(stored?.effects, defaultSound.effects),
	background: stored?.background === true,
});

/** Builds the volume sliders and the background switch. Returns the refresh callbacks. */
export function soundControls(
	translator: Translator,
	sound: SoundLevels,
	panel: HTMLElement,
	change: () => void,
) {
	const { formatMessage } = translator;
	const percent = new Intl.NumberFormat(translator.locale, {
		style: "percent",
	});
	const rows = (
		[
			["master", "settingsVolumeMaster"],
			["music", "settingsVolumeMusic"],
			["ambience", "settingsVolumeAmbience"],
			["effects", "settingsVolumeEffects"],
		] as const
	).map(([name, label]) =>
		rangeRow(
			formatMessage(label),
			[0, 1, 0.05],
			percent.format,
			() => sound[name],
			(value) => {
				sound[name] = value;
				change();
			},
		),
	);
	const background = stepper(
		translator,
		"settingsSoundBackground",
		[
			[false, formatMessage("settingsOff")],
			[true, formatMessage("settingsOn")],
		] as const,
		() => sound.background,
		(value) => {
			sound.background = value;
			change();
		},
		"settingsSoundBackgroundHint",
	);
	const volumes = settingsSection(panel, translator, "settingsVolumes");
	volumes.append(...rows.map(({ root }) => root), background.root);
	return [...rows.map(({ update }) => update), background.update];
}
