import type { Translator } from "./catalogs/format-message";
import { element, setLabelAttribute } from "./components/dom";

const preferenceKey = "kinfall.reduceMotion";

export function createMotion(root: HTMLElement) {
	const system = matchMedia("(prefers-reduced-motion: reduce)");
	const listeners = new Set<(reduced: boolean) => void>();
	let userPreference = localStorage.getItem(preferenceKey) === "true";

	const reduced = () => userPreference || system.matches;
	function refresh(): void {
		root.toggleAttribute("data-reduced-motion", reduced());
		for (const listener of listeners) listener(reduced());
	}

	system.addEventListener("change", refresh);
	refresh();

	return {
		reduced,
		get userPreference() {
			return userPreference;
		},
		setUserPreference(value: boolean) {
			userPreference = value;
			localStorage.setItem(preferenceKey, String(value));
			refresh();
		},
		subscribe(listener: (reduced: boolean) => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
}

export type Motion = ReturnType<typeof createMotion>;

export function motionSetting(
	{ formatMessage }: Translator,
	motion: Motion,
): HTMLLabelElement {
	const label = element("label", "kf-motion-setting");
	const input = element("input");
	input.type = "checkbox";
	input.checked = motion.userPreference;
	setLabelAttribute(input, "title", formatMessage("reduceMotionHint"));
	input.addEventListener("change", () =>
		motion.setUserPreference(input.checked),
	);
	label.append(input, element("span", "", formatMessage("reduceMotion")));
	return label;
}
