import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import "./design-system";

type OrderControl = {
	label: PlainMessage;
	shortcut: PlainMessage;
};

const fieldControls = {
	move: { label: "hudGo", shortcut: "hudRightClick" },
	run: { label: "hudRun", shortcut: "hudRunKey" },
	gather: { label: "hudGather", shortcut: "hudGatherKey" },
	work: { label: "hudWork", shortcut: "hudWorkKey" },
	wait: { label: "hudWait", shortcut: "hudWaitKey" },
} as const satisfies Record<string, OrderControl>;

type Order = keyof typeof fieldControls;

export function orderBar(
	{ formatMessage }: Translator,
	onOrder: (order: Order) => void,
) {
	const root = element("div", "kf-orders kf-paper");
	root.setAttribute("role", "toolbar");
	root.setAttribute("aria-label", formatMessage("orders"));
	const plate = element("span", "kf-orders__plate");
	plate.setAttribute("aria-hidden", "true");
	root.append(plate);

	const orders = Object.keys(fieldControls) as Order[];
	const controls = orders.map((order) => {
		const field = fieldControls[order];
		const shortcut = formatMessage(field.shortcut);
		const control = element("button", "kf-order");
		control.type = "button";
		control.title = formatMessage("shortcutHint", { key: shortcut });
		if (order !== "move") control.setAttribute("aria-keyshortcuts", shortcut);
		control.append(
			element("span", "", formatMessage(field.label)),
			element("kbd", "kf-key", shortcut),
		);
		control.addEventListener("click", () => onOrder(order));
		root.append(control);
		return control;
	});

	return {
		root,
		select(order: Order, enabled: boolean) {
			const selected = orders.indexOf(order);
			controls.forEach((control, index) => {
				control.disabled = !enabled;
				control.setAttribute("aria-pressed", String(index === selected));
			});
			root.style.setProperty("--order-index", String(selected));
		},
	};
}
