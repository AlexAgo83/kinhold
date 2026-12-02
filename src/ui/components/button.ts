import type { LocalizedText, Translator } from "../catalogs/format-message";
import { element, setLabelAttribute, withShortcut } from "./dom";
import { attachTooltip } from "./memory-tooltip";
import "./actions.css";

interface ButtonOptions {
	label: LocalizedText;
	variant?: "primary" | "secondary";
	shortcut?: LocalizedText;
	disabledReason?: LocalizedText;
	onAction?: () => void;
}

export function createButton(
	{ formatMessage }: Translator,
	options: ButtonOptions,
) {
	const {
		label,
		shortcut,
		disabledReason,
		onAction,
		variant = "secondary",
	} = options;
	const button = element("button", `kf-btn kf-btn--${variant}`);
	button.type = "button";
	button.append(element("span", "", label));
	if (shortcut) {
		withShortcut(button, shortcut);
		setLabelAttribute(
			button,
			"title",
			formatMessage("shortcutHint", { key: shortcut }),
		);
		button.addEventListener("keydown", (event) => {
			if (
				event.repeat ||
				event.altKey ||
				event.ctrlKey ||
				event.metaKey ||
				event.key.toLowerCase() !== shortcut.toLowerCase()
			)
				return;
			event.preventDefault();
			button.click();
		});
	}
	if (onAction) button.addEventListener("click", onAction);
	if (!disabledReason) return { node: button, button };

	button.disabled = true;
	const anchor = element("span", "kf-button-anchor");
	anchor.tabIndex = 0;
	anchor.setAttribute("role", "group");
	setLabelAttribute(anchor, "aria-label", label);
	anchor.append(button);
	const tip = element("span", "kf-tip kf-tip--help kf-paper", disabledReason);
	tip.setAttribute("role", "tooltip");
	attachTooltip(anchor, anchor, tip);
	return { node: anchor, button };
}
