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
	behaveLikeAGame();
	// Shown by the stylesheet in windows smaller than 1280 x 720: there is no small-screen layout.
	const small = document.createElement("p");
	small.className = "kf-window-small";
	small.textContent = formatMessage("windowTooSmall");
	// Browser tests keep small canvases for software WebGL; `?windowNotice` shows the notice there too.
	if (
		import.meta.env.MODE !== "browser-test" ||
		new URLSearchParams(location.search).has("windowNotice")
	)
		document.body.append(small);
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

/** A game, not a page: no page zoom from ctrl+wheel or pinch, no native drag of buttons and images. */
function behaveLikeAGame() {
	addEventListener(
		"wheel",
		(event) => {
			if (event.ctrlKey) event.preventDefault();
		},
		{ passive: false },
	);
	// Safari reports a trackpad pinch as gesture events, not ctrl+wheel.
	for (const type of ["gesturestart", "gesturechange"])
		addEventListener(type, (event) => event.preventDefault());
	addEventListener("dragstart", (event) => event.preventDefault());
}
