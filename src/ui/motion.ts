import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import "./tokens";
import "./motion.css";

const setting = "kinfall.reduceMotion";
const listeners = new EventTarget();
let system: MediaQueryList | undefined;

export function initializeMotion(): void {
	if (system) return;
	system = matchMedia("(prefers-reduced-motion: reduce)");
	system.addEventListener("change", notify);
	try {
		setReducedMotion(localStorage.getItem(setting) === "true", false);
	} catch {
		notify();
	}
}

function notify(): void {
	listeners.dispatchEvent(new Event("change"));
}

export function isMotionReduced(): boolean {
	return Boolean(
		system?.matches ||
			document.documentElement.hasAttribute("data-reduce-motion"),
	);
}

export function watchMotion(listener: () => void, signal: AbortSignal): void {
	listeners.addEventListener("change", listener, { signal });
}

function setReducedMotion(reduced: boolean, persist = true): void {
	document.documentElement.toggleAttribute("data-reduce-motion", reduced);
	if (persist) {
		try {
			localStorage.setItem(setting, String(reduced));
		} catch {
			// The current session still uses the setting when storage is unavailable.
		}
	}
	notify();
}

export function motionSetting({ formatMessage }: Translator): HTMLLabelElement {
	initializeMotion();
	const label = element("label", "kf-motion-setting");
	const input = element("input");
	input.type = "checkbox";
	input.checked = document.documentElement.hasAttribute("data-reduce-motion");
	input.addEventListener("change", () => setReducedMotion(input.checked));
	label.append(input, formatMessage("reduceMotion"));
	return label;
}
