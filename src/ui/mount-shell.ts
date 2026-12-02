import type { Translator } from "./catalogs/format-message";
import { element, setLabelAttribute, setText } from "./components/dom";
import { createMotion, motionSetting } from "./motion";
import { applyTheme } from "./tokens";
import "./components/fonts.css";
import "./components/paper.css";
import "./shell.css";

export function mountShell(
	translator: Translator,
	version: string,
): HTMLCanvasElement {
	const { locale, formatMessage } = translator;
	document.documentElement.lang = locale;
	setText(
		document.head.querySelector("title") ??
			document.head.appendChild(element("title")),
		formatMessage("title"),
	);

	const canvas = document.createElement("canvas");
	setLabelAttribute(canvas, "aria-label", formatMessage("scene"));

	const footer = element("footer", "kf-ui kf-shell-footer");
	applyTheme(
		footer,
		matchMedia("(prefers-color-scheme: dark)").matches ? "dusk" : "parchment",
	);
	const motion = createMotion(footer);
	footer.append(
		element("p", "", formatMessage("version", { version })),
		motionSetting(translator, motion),
	);
	document.body.classList.add("kf-shell");
	document.body.append(canvas, footer);
	return canvas;
}
