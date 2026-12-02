import type { Button } from "./button";
import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element, uiId } from "./dom";
import "./design-system";

type PanelOptions = {
	title: PlainMessage;
	meta?: { day: number; shut: number };
	rows: readonly HTMLElement[];
	actions?: readonly Button[];
	edge?: "left" | "right";
	dismissible?: boolean;
};

export function panel(
	{ formatMessage, locale }: Translator,
	options: PanelOptions,
) {
	const root = element("section", "kf-panel kf-paper");
	root.dataset.edge = options.edge ?? "left";
	root.tabIndex = -1;
	root.hidden = true;
	const header = element("header", "kf-panel__head");
	const title = element("h2", "", formatMessage(options.title));
	title.id = uiId();
	root.setAttribute("aria-labelledby", title.id);
	header.append(title);
	if (options.meta) {
		const numbers = new Intl.NumberFormat(locale);
		header.append(
			element(
				"span",
				"kf-panel__meta",
				formatMessage("panelMeta", {
					day: numbers.format(options.meta.day),
					shut: numbers.format(options.meta.shut),
				}),
			),
		);
	}

	const body = element("div", "kf-panel__body");
	options.rows.forEach((row, index) => {
		const entry = element("div");
		entry.style.setProperty("--row-delay", `${index * 60}ms`);
		entry.append(row);
		body.append(entry);
	});
	root.append(header, body);

	const actions = options.actions ?? [];
	const primary = actions.find((action) => action.primary);
	if (actions.length) {
		const footer = element("footer", "kf-panel__foot");
		footer.append(
			...actions
				.filter((action) => !action.primary)
				.map((action) => action.root),
		);
		if (primary) footer.append(primary.root);
		root.append(footer);
	}

	let opener: HTMLElement | undefined;
	let closing: Animation | undefined;
	function open(trigger?: HTMLElement) {
		opener = trigger ?? opener;
		closing = undefined;
		root.hidden = false;
		root.inert = false;
		root.classList.remove("is-out", "is-in");
		void root.offsetWidth;
		root.classList.add("is-in");
		if (trigger) root.focus();
	}
	function close() {
		if (root.hidden || root.inert) return;
		if (root.contains(document.activeElement)) opener?.focus();
		root.inert = true;
		root.classList.remove("is-in");
		root.classList.add("is-out");
		const animation = root.getAnimations()[0];
		closing = animation;
		const hide = () => {
			if (root.inert && closing === animation) root.hidden = true;
		};
		if (animation) void animation.finished.then(hide, hide);
		else hide();
	}
	root.addEventListener("keydown", (event) => {
		if (options.dismissible !== false && event.key === "Escape") {
			event.stopPropagation();
			close();
		}
	});
	return { root, open, close };
}
