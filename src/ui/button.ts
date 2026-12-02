import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element, uiId } from "./dom";
import "./design-system";

type Shortcut = Readonly<{ key: string; label: PlainMessage }>;
type ButtonOptions = {
	label: PlainMessage;
	primary?: boolean;
	shortcut?: Shortcut;
	shortcutScope?: HTMLElement;
	disabledReason?: PlainMessage;
	onPress?: () => void;
};

export function button({ formatMessage }: Translator, options: ButtonOptions) {
	const root = element("span", "kf-button-wrap");
	const control = element("button", "kf-btn", formatMessage(options.label));
	control.type = "button";
	control.classList.toggle("kf-btn--primary", Boolean(options.primary));
	root.append(control);

	const { shortcut, shortcutScope = root, disabledReason, onPress } = options;
	if (onPress) control.addEventListener("click", onPress);
	if (shortcut) {
		const label = formatMessage(shortcut.label);
		const cap = element("kbd", "kf-key", label);
		cap.setAttribute("aria-hidden", "true");
		control.append(cap);
		control.title = formatMessage("shortcutHint", { key: label });
		control.setAttribute("aria-keyshortcuts", shortcut.key);
		shortcutScope.addEventListener("keydown", (event) => {
			if (
				event.defaultPrevented ||
				event.repeat ||
				event.altKey ||
				event.ctrlKey ||
				event.metaKey ||
				event.shiftKey ||
				!control.isConnected ||
				control.disabled ||
				control.closest("[hidden], [inert]") ||
				event.key.toLowerCase() !== shortcut.key.toLowerCase()
			)
				return;
			event.preventDefault();
			control.click();
		});
	}
	if (disabledReason) {
		control.disabled = true;
		root.tabIndex = 0;
		const reason = element(
			"span",
			"kf-button-reason kf-paper",
			formatMessage(disabledReason),
		);
		reason.id = uiId();
		reason.setAttribute("role", "tooltip");
		root.setAttribute("aria-describedby", reason.id);
		control.setAttribute("aria-describedby", reason.id);
		root.append(reason);
	}
	return { root, control, primary: Boolean(options.primary) };
}

export type Button = ReturnType<typeof button>;
