import type { PlainMessage, Translator } from "./catalogs/format-message";
import type { Preview } from "./character-creator-families";
import { element, icon, path } from "./dom";
import "./character-creator-zoom.css";
import { settingButton } from "./settings-stepper";

export function creatorPreviewPane(
	{ formatMessage: msg }: Translator,
	parent: HTMLElement,
	createPreview: (canvas: HTMLCanvasElement) => Preview,
) {
	const root = element("div", "kf-creator__preview");
	const canvas = element("canvas", "kf-creator__view");
	canvas.setAttribute("aria-label", msg("creatorPreview"));
	const hint = element("p", "kf-creator__hint", msg("creatorOrbitHint"));
	const bar = element("div", "kf-creator__bar kf-paper");
	bar.setAttribute("role", "group");
	bar.setAttribute("aria-label", msg("creatorFraming"));
	// A vertical slider on the right edge: the top brings the model closer, the bottom takes it away.
	const zoom = element("input", "kf-creator__zoom");
	zoom.type = "range";
	zoom.min = "0";
	zoom.max = "1000";
	zoom.step = "10";
	zoom.value = "500";
	zoom.setAttribute("aria-label", msg("creatorZoom"));
	zoom.setAttribute("aria-orientation", "vertical");
	zoom.title = msg("creatorZoom");
	root.append(canvas, hint, bar, zoom);
	parent.append(root);

	const preview = createPreview(canvas);
	// The slider reads high when close, as an upward slide reads as nearer.
	zoom.addEventListener("input", () =>
		preview.zoom(1 - Number(zoom.value) / 1000),
	);
	preview.onZoom((level) => {
		zoom.value = String(Math.round((1 - level) * 1000));
	});
	canvas.tabIndex = 0;
	function frame(mode: "face" | "body") {
		preview.frame(mode);
		face.setAttribute("aria-pressed", String(mode === "face"));
		body.setAttribute("aria-pressed", String(mode === "body"));
	}
	const face = settingButton(msg("creatorFace"), () => frame("face"));
	const body = settingButton(msg("creatorFullBody"), () => frame("body"));
	const lights = [
		[14, "creatorDay"],
		[18.5, "modelsDusk"],
		[1, "modelsNight"],
	] as const;
	let index = 0;
	const light = settingButton(msg(lights[0][1]), () => {
		index = (index + 1) % lights.length;
		const [hour, label] = lights[index] ?? lights[0];
		preview.hour(hour);
		light.textContent = msg(label);
	});
	light.setAttribute("aria-live", "polite");
	function rotation(label: PlainMessage, delta: number) {
		const button = settingButton("", () => preview.rotate(delta));
		button.setAttribute("aria-label", msg(label));
		button.title = msg(label);
		const arrow = icon(24, path("M4 5v6h6M4 11a8 8 0 1 1 1 6"));
		if (delta > 0) arrow.classList.add("kf-creator__reverse");
		button.append(arrow);
		return button;
	}
	bar.append(
		rotation("creatorRotateLeft", -Math.PI / 8),
		face,
		body,
		light,
		rotation("creatorRotateRight", Math.PI / 8),
	);
	frame("body");
	preview.hour(lights[0][0]);
	return { root, preview };
}
