import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import "./design-system";

export type Stance = "sneak" | "walk" | "run";

const stances = {
	sneak: { label: "stanceSneak", shortcut: "stanceSneakKey" },
	walk: { label: "stanceWalk", shortcut: "stanceWalkKey" },
	run: { label: "stanceRun", shortcut: "hudRunKey" },
} as const satisfies Record<
	Stance,
	{ label: PlainMessage; shortcut: PlainMessage }
>;

/** The gait of the selected character: three buttons, the active one pressed. */
export function stanceBar(
	{ formatMessage }: Translator,
	onStance: (stance: Stance) => void,
) {
	const root = element("div", "kf-orders kf-paper");
	root.setAttribute("role", "toolbar");
	root.setAttribute("aria-label", formatMessage("stanceBar"));
	root.style.setProperty("--order-count", "3");
	const plate = element("span", "kf-orders__plate");
	plate.setAttribute("aria-hidden", "true");
	root.append(plate);

	const order = Object.keys(stances) as Stance[];
	const controls = order.map((stance) => {
		const { label, shortcut } = stances[stance];
		const key = formatMessage(shortcut);
		const control = element("button", "kf-order");
		control.type = "button";
		control.dataset.stance = stance;
		control.title = formatMessage("shortcutHint", { key });
		control.setAttribute("aria-keyshortcuts", key);
		control.append(
			element("span", "", formatMessage(label)),
			element("kbd", "kf-key", key),
		);
		control.addEventListener("click", () => onStance(stance));
		root.append(control);
		return control;
	});

	return {
		root,
		select(stance: Stance, enabled: boolean) {
			const selected = order.indexOf(stance);
			controls.forEach((control, index) => {
				control.disabled = !enabled;
				control.setAttribute("aria-pressed", String(index === selected));
			});
			root.style.setProperty("--order-index", String(selected));
		},
	};
}
