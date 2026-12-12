import type { Translator } from "./catalogs/format-message";
import { rangeRow } from "./settings-range";

export type CameraSettings = {
	speed: number;
	zoomOut: number;
};

export const defaultCamera: CameraSettings = { speed: 1, zoomOut: 1 };

export function loadCamera(saved?: Partial<CameraSettings>): CameraSettings {
	return {
		speed: readMultiplier(saved?.speed, defaultCamera.speed),
		zoomOut: readMultiplier(saved?.zoomOut, defaultCamera.zoomOut),
	};
}

function readMultiplier(value: unknown, fallback: number) {
	return typeof value === "number" && value >= 0.5 && value <= 2
		? value
		: fallback;
}

export function cameraControls(
	{ locale, formatMessage }: Translator,
	camera: CameraSettings,
	panel: HTMLElement,
	change: () => void,
) {
	const number = new Intl.NumberFormat(locale, {
		minimumFractionDigits: 1,
		maximumFractionDigits: 2,
	});
	const refresh: (() => void)[] = [];
	for (const [key, label, hint, low, high] of [
		[
			"speed",
			"settingsCameraSpeed",
			"settingsCameraSpeedHint",
			"settingsCameraSlow",
			"settingsCameraFast",
		],
		[
			"zoomOut",
			"settingsCameraZoom",
			"settingsCameraZoomHint",
			"settingsCameraNear",
			"settingsCameraFar",
		],
	] as const) {
		const row = rangeRow(
			formatMessage(label),
			[-1, 1, 0.05],
			(value) => `×${number.format(2 ** value)}`,
			() => Math.log2(camera[key]),
			(value) => {
				camera[key] = 2 ** value;
				change();
			},
			{
				hint: formatMessage(hint),
				marks: [
					formatMessage(low),
					formatMessage("settingsCameraCurrent"),
					formatMessage(high),
				],
				id: `settings-camera-${key}`,
			},
		);
		panel.append(row.root);
		refresh.push(row.update);
	}
	return refresh;
}
