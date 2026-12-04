import type { Translator } from "./catalogs/format-message";
import { motionSetting } from "./motion";
import "./shell.css";

export function mountShell(
	translator: Translator,
	version: string,
	showFooter = true,
): HTMLCanvasElement {
	const { locale, formatMessage } = translator;
	document.body.classList.add("kf-shell");
	document.documentElement.lang = locale;
	document.title = formatMessage("title");

	const canvas = document.createElement("canvas");
	canvas.setAttribute("aria-label", formatMessage("scene"));

	if (!showFooter) return canvas;

	const label = document.createElement("p");
	label.textContent = formatMessage("version", { version });

	const footer = document.createElement("footer");
	footer.append(label, motionSetting(translator));
	document.body.append(canvas, footer);
	return canvas;
}
