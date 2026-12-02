import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";

const preferenceKey = "kinfall-squad-hints";

export function squadHints({ formatMessage }: Translator) {
	const root = element("div", "kf-squad-hints");
	const label = element("label", "", formatMessage("squadHints"));
	const toggle = element("input");
	toggle.type = "checkbox";
	try {
		toggle.checked = localStorage.getItem(preferenceKey) !== "off";
	} catch {
		toggle.checked = true;
	}
	label.prepend(toggle);
	const speech = element("div", "kf-squad-speech");
	speech.setAttribute("aria-live", "polite");
	root.append(label, speech);
	const seen = new Set<string>();
	let spoken: string[] = [];
	toggle.addEventListener("change", () => {
		speech.hidden = !toggle.checked;
		if (!toggle.checked) speech.replaceChildren();
		try {
			localStorage.setItem(preferenceKey, toggle.checked ? "on" : "off");
		} catch {
			// The in-page toggle also works without storage.
		}
	});

	return {
		root,
		update(hints: readonly { key: string; line: string }[]) {
			const lines = [];
			const keys = [];
			for (const { key, line } of hints) {
				if (seen.has(key)) continue;
				seen.add(key);
				if (toggle.checked) {
					lines.push(element("p", "", line));
					keys.push(key);
				}
			}
			if (
				lines.length ||
				spoken.some((key) => !hints.some((hint) => hint.key === key))
			) {
				speech.replaceChildren(...lines);
				spoken = keys;
			}
		},
		reset() {
			spoken = [];
			speech.replaceChildren();
		},
	};
}
