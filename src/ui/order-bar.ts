import type { Translator } from "./catalogs/format-message";
import { type Order, orderForShortcut, orderKeys } from "./component-state";
import { element, icon, path } from "./dom";
import "./design-system";

const orderIcons: Record<Order, string> = {
	move: "M4 12h13M13 7l5 5-5 5",
	attack: "M5 19 17 7M14 5l5 0 0 5M8 14l2 2",
	guard: "M12 3 19 6v5c0 5-3 8-7 10-4-2-7-5-7-10V6z",
	work: "M5 19 13 11M12 5l7 7-3 1-5-5zM4 20h6",
	retreat: "M19 12H6M10 7l-5 5 5 5",
};

export function orderBar(
	{ formatMessage }: Translator,
	initial: Order = "move",
	onOrder?: (order: Order) => void,
	available: readonly Order[] = orderKeys,
) {
	const root = element("div", "kf-orders kf-paper");
	root.setAttribute("role", "toolbar");
	root.setAttribute("aria-label", formatMessage("orders"));
	const plate = element("span", "kf-orders__plate");
	plate.setAttribute("aria-hidden", "true");
	root.append(plate);
	root.style.setProperty("--order-count", String(available.length));

	const controls = available.map((order) => {
		const index = orderKeys.indexOf(order);
		const control = element("button", "kf-order");
		const key = `F${index + 1}`;
		const shortcut = formatMessage("functionKey", {
			number: String(index + 1),
		});
		control.type = "button";
		control.title = formatMessage("shortcutHint", { key: shortcut });
		control.setAttribute("aria-keyshortcuts", key);
		const cap = element("kbd", "kf-key", shortcut);
		cap.setAttribute("aria-hidden", "true");
		control.append(
			icon(24, path(orderIcons[order])),
			element("span", "", formatMessage(order)),
			cap,
		);
		control.addEventListener("click", () => issue(order));
		root.append(control);
		return control;
	});

	function select(order?: Order) {
		const selected = order ? available.indexOf(order) : -1;
		plate.hidden = selected < 0;
		controls.forEach((control, index) => {
			control.setAttribute("aria-pressed", String(index === selected));
		});
		root.style.setProperty("--order-index", String(selected));
	}
	function issue(order: Order) {
		select(order);
		onOrder?.(order);
	}
	function handleShortcut(event: KeyboardEvent) {
		if (
			event.defaultPrevented ||
			event.altKey ||
			event.ctrlKey ||
			event.metaKey ||
			event.shiftKey
		)
			return;
		const order = orderForShortcut(event.key);
		if (!order || !available.includes(order)) return;
		event.preventDefault();
		if (!event.repeat) issue(order);
	}
	root.addEventListener("keydown", handleShortcut);
	select(initial);
	return { root, select, handleShortcut };
}
