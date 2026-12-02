import type { LocalizedText, Translator } from "../catalogs/format-message";
import type { Motion } from "../motion";
import { element, setLabelAttribute, shortcut } from "./dom";
import "./panel.css";

interface PanelOptions {
	title: LocalizedText;
	meta?: LocalizedText;
	rows: readonly HTMLElement[];
	secondaryActions?: readonly HTMLElement[];
	primaryAction?: HTMLElement;
	onClose?: () => void;
}

export function createPanel(
	{ formatMessage }: Translator,
	motion: Motion,
	options: PanelOptions,
) {
	const {
		title,
		meta,
		rows,
		secondaryActions = [],
		primaryAction,
		onClose,
	} = options;
	const node = element("section", "kf-panel kf-paper");
	node.tabIndex = -1;
	setLabelAttribute(node, "aria-label", title);
	shortcut(node, formatMessage("keyEscape"));
	setLabelAttribute(node, "title", formatMessage("closePanelHint"));

	const head = element("header", "kf-panel__head");
	head.append(element("h2", "", title));
	if (meta) head.append(element("span", "kf-panel__meta", meta));
	const body = element("div", "kf-panel__body");
	rows.forEach((row, index) => {
		row.style.setProperty("--row-delay", `${60 * index}ms`);
		body.append(row);
	});
	const foot = element("footer", "kf-panel__foot");
	foot.append(...secondaryActions);
	if (primaryAction) foot.append(primaryAction);
	node.append(head, body);
	if (foot.childElementCount > 0) node.append(foot);

	let open = true;
	let transition = 0;
	function show(): void {
		transition++;
		open = true;
		node.hidden = false;
		node.classList.remove("is-in", "is-out");
		void node.offsetWidth;
		node.classList.add("is-in");
	}

	function finishClose(expected: number): void {
		if (expected !== transition) return;
		node.hidden = true;
		node.classList.remove("is-out");
		onClose?.();
	}

	function close(): void {
		if (!open) return;
		open = false;
		const expected = ++transition;
		const finish = () => finishClose(expected);
		node.classList.remove("is-in");
		node.classList.add("is-out");
		const [animation] = node.getAnimations();
		if (motion.reduced() || !animation) finish();
		else void animation.finished.then(finish, finish);
	}

	node.addEventListener("keydown", (event) => {
		if (event.defaultPrevented) return;
		if (event.key === "Escape") {
			event.stopPropagation();
			close();
			return;
		}
		const actions = foot.querySelectorAll<HTMLButtonElement>(
			"button[aria-keyshortcuts]",
		);
		for (const action of actions) {
			if (
				action.getAttribute("aria-keyshortcuts")?.toLowerCase() !==
				event.key.toLowerCase()
			)
				continue;
			if (event.altKey || event.ctrlKey || event.metaKey || event.repeat)
				return;
			event.preventDefault();
			action.click();
			return;
		}
	});
	node.classList.add("is-in");
	return { node, show, close };
}
