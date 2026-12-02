import type { LocalizedText, Translator } from "../catalogs/format-message";
import { element, icon, setLabelAttribute, shape, withShortcut } from "./dom";
import { selectOrder } from "./state";
import "./actions.css";

const paths = {
	move: "M4 12h13M13 7l5 5-5 5",
	attack: "M5 19 17 7M14 5l5 0 0 5M8 14l2 2",
	guard: "M12 3 19 6v5c0 5-3 8-7 10-4-2-7-5-7-10V6z",
	work: "M5 19 13 11M12 5l7 7-3 1-5-5zM4 20h6",
	retreat: "M19 12H6M10 7l-5 5 5 5",
} as const;

export type Order = keyof typeof paths;
interface OrderEntry {
	id: Order;
	label: LocalizedText;
	key: LocalizedText;
}

export function createOrderBar(
	{ formatMessage }: Translator,
	orders: readonly OrderEntry[],
	initial: Order,
	onOrder?: (order: Order) => void,
) {
	const node = element("div", "kf-orders kf-paper");
	node.setAttribute("role", "toolbar");
	setLabelAttribute(node, "aria-label", formatMessage("orders"));
	const plate = element("span", "kf-orders__plate");
	plate.setAttribute("aria-hidden", "true");
	node.append(plate);

	const buttons = new Map<Order, HTMLButtonElement>();
	const ids = orders.map(({ id }) => id);
	let current: Order | undefined;

	function positionPlate(): void {
		const active = current && buttons.get(current);
		plate.hidden = !active;
		if (!active) return;
		plate.style.width = `${active.offsetWidth}px`;
		plate.style.transform = `translateX(${active.offsetLeft}px)`;
	}

	function select(order: Order): void {
		current = selectOrder(ids, current, order);
		positionPlate();
		for (const [id, button] of buttons) {
			button.setAttribute("aria-pressed", String(current === id));
		}
	}

	function activate(order: Order): void {
		select(order);
		onOrder?.(order);
	}

	for (const { id, label, key } of orders) {
		const button = element("button", "kf-order");
		button.type = "button";
		button.append(
			icon(24, shape("path", { d: paths[id] })),
			element("span", "", label),
		);
		withShortcut(button, key);
		setLabelAttribute(button, "title", formatMessage("shortcutHint", { key }));
		button.addEventListener("click", () => activate(id));
		buttons.set(id, button);
		node.append(button);
	}

	node.addEventListener("keydown", (event) => {
		if (event.altKey || event.ctrlKey || event.metaKey) return;
		const shortcut = orders.find(({ key }) => key === event.key);
		if (shortcut) {
			event.preventDefault();
			if (!event.repeat) {
				buttons.get(shortcut.id)?.focus();
				activate(shortcut.id);
			}
			return;
		}
		if (!(event.target instanceof HTMLButtonElement)) return;
		const index = Array.from(buttons.values()).indexOf(event.target);
		const nextIndex =
			event.key === "ArrowRight"
				? index + 1
				: event.key === "ArrowLeft"
					? index - 1
					: undefined;
		if (nextIndex === undefined || index < 0) return;
		const next = ids[(nextIndex + ids.length) % ids.length];
		if (next) {
			event.preventDefault();
			buttons.get(next)?.focus();
		}
	});

	node.style.setProperty("--order-count", String(Math.max(1, orders.length)));
	new ResizeObserver(positionPlate).observe(node);
	select(ids.includes(initial) ? initial : (ids[0] ?? initial));
	return { node, select };
}
