import type { Translator } from "./catalogs/format-message";
import "./shell.css";

export function mountShell(
	{ locale, formatMessage }: Translator,
	version: string,
): HTMLCanvasElement {
	document.documentElement.lang = locale;
	document.title = formatMessage("title");

	const canvas = document.createElement("canvas");
	canvas.setAttribute("aria-label", formatMessage("scene"));

	const label = document.createElement("p");
	label.textContent = formatMessage("version", { version });

	document.body.append(canvas, label);
	return canvas;
}
