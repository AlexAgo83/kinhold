import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element, icon, path } from "./dom";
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

// A circle as a path, so every mark is drawn by the same stroke rules as the rest of the icons.
const head = (cx: number, cy: number) =>
	`M${cx - 2.6} ${cy}a2.6 2.6 0 1 0 5.2 0 2.6 2.6 0 1 0-5.2 0`;
// Line figures from the approved mockup: a crouched figure, one upright, one at a run.
const marks = {
	sneak: {
		box: "0 0 26 20",
		d: `${head(15, 4)}M5 18l5-4 3-5 5 3 4 1M13 9l-2 6 4 3`,
	},
	walk: {
		box: "0 0 20 22",
		d: `${head(11, 3)}M10 7l-1 7 3 6M9 14l-3 6M10 8l-4 4M10 8l4 3`,
	},
	run: {
		box: "0 0 26 22",
		d: `${head(16, 3)}M14 7l-3 6 4 3-2 5M11 13l-6 2M14 8l-5 0-3 3M14 8l4 4 4-1`,
	},
} as const satisfies Record<Stance, { box: string; d: string }>;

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
		const mark = icon(26, path(marks[stance].d));
		mark.setAttribute("viewBox", marks[stance].box);
		const text = element("span", "kf-order__label", formatMessage(label));
		text.append(" ", element("kbd", "kf-key", key));
		control.append(mark, text);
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
