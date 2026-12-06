import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { hudPanel } from "./region-hud-panels";

export type GroundAction = "go" | "gather" | "work" | "wait" | "examine";

type Row = {
	action: GroundAction;
	label: PlainMessage;
	hint: PlainMessage;
};

const rows: readonly Row[] = [
	{ action: "go", label: "hudGoHere", hint: "hudDefaultAction" },
	{ action: "gather", label: "hudGather", hint: "hudGatherKey" },
	{ action: "work", label: "hudWork", hint: "hudWorkKey" },
	{ action: "wait", label: "hudWaitHere", hint: "hudWaitKey" },
	{ action: "examine", label: "hudExamine", hint: "hudDefaultAction" },
];

/**
 * The right-click menu for the ground: what is under the pointer, then the actions that suit it.
 * Arrows move between enabled rows, Enter picks, Escape or a click elsewhere closes.
 */
export function groundMenu(
	root: HTMLElement,
	{ formatMessage }: Translator,
	pick: (action: GroundAction) => void,
) {
	const menu = hudPanel("kf-hud-context kf-ground-menu", "top");
	menu.hidden = true;
	menu.setAttribute("role", "menu");
	menu.setAttribute("aria-label", formatMessage("hudActions"));
	const heading = element("h2");
	menu.append(heading);
	root.append(menu);

	const buttons = rows.map(({ action, label, hint }) => {
		const control = element("button", "kf-btn kf-base-btn kf-hud-row");
		control.type = "button";
		control.dataset.action = action;
		control.setAttribute("role", "menuitem");
		control.append(
			element("span", "", formatMessage(label)),
			element(
				"small",
				action === "go" || action === "examine" ? "" : "kf-key",
				action === "go"
					? formatMessage("hudDefaultAction")
					: action === "examine"
						? ""
						: formatMessage(hint),
			),
		);
		control.addEventListener("click", () => {
			close();
			pick(action);
		});
		return control;
	});

	function close(focus = true) {
		if (menu.hidden) return false;
		menu.hidden = true;
		window.removeEventListener("keydown", keys, true);
		window.removeEventListener("pointermove", hover, true);
		if (focus) document.querySelector<HTMLElement>(".kf-base-canvas")?.focus();
		return true;
	}
	function enabled() {
		return buttons.filter((control) => !control.disabled);
	}
	function move(step: number) {
		const list = enabled();
		const at = list.indexOf(document.activeElement as HTMLButtonElement);
		const target =
			at < 0
				? step > 0
					? 0
					: list.length - 1
				: (at + step + list.length) % list.length;
		list[target]?.focus({ preventScroll: true });
	}
	// While the menu is open the arrows walk its rows and Enter picks, without moving the camera;
	// the menu does not take focus, so every other key keeps working in the game.
	function keys(event: KeyboardEvent) {
		// A dialog (pause, settings, the sheet) owns the keyboard while it is open.
		if (document.querySelector("dialog[open]")) return;
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			event.stopPropagation();
			move(event.key === "ArrowDown" ? 1 : -1);
		} else if (event.key === "Enter") {
			event.preventDefault();
			event.stopPropagation();
			const focused = buttons.find(
				(control) => control === document.activeElement,
			);
			(focused ?? enabled()[0])?.click();
		} else if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			close();
		}
	}
	// The menu never takes the mouse: orders, orbits and drags that start over it still reach the scene.
	// A left click that lands on a row is recognised by position (see click) and the pointer lights the row.
	function rowAt(x: number, y: number) {
		return buttons.find((control) => {
			const box = control.getBoundingClientRect();
			return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
		});
	}
	function hover(event: PointerEvent) {
		const row = rowAt(event.clientX, event.clientY);
		for (const control of buttons)
			control.classList.toggle(
				"is-hover",
				control === row && !control.disabled,
			);
	}
	root.addEventListener(
		"pointerdown",
		(event) => {
			// A left press on the scene is judged on release (click); on any other control it just closes.
			if (event.button !== 0 || !(event.target instanceof HTMLCanvasElement))
				close(false);
		},
		true,
	);

	return {
		show(
			point: { x: number; y: number },
			title = formatMessage("hudGround"),
			// Nothing on bare ground can be examined.
			allowed: ReadonlySet<GroundAction> = new Set([
				"go",
				"gather",
				"work",
				"wait",
			]),
		) {
			heading.textContent = title;
			for (const control of buttons)
				control.disabled = !allowed.has(control.dataset.action as GroundAction);
			buttons[0]?.classList.add("kf-ground-menu__default");
			menu.replaceChildren(heading, ...buttons);
			menu.hidden = false;
			const scale = Number(getComputedStyle(menu).zoom) || 1;
			const maxX = innerWidth / scale - menu.offsetWidth;
			const maxY = innerHeight / scale - menu.offsetHeight;
			menu.style.left = `${Math.max(0, Math.min(point.x / scale, maxX))}px`;
			menu.style.top = `${Math.max(0, Math.min(point.y / scale, maxY))}px`;
			window.addEventListener("keydown", keys, true);
			window.addEventListener("pointermove", hover, true);
		},
		/**
		 * A left click at a screen point: true when it picked a row or hit the menu, which keeps the scene's
		 * selection untouched; false (and the menu closes) when it landed elsewhere.
		 */
		click(point: { x: number; y: number }) {
			if (menu.hidden) return false;
			// The scene fills the HUD, so its points are offsets from the HUD's corner.
			const origin = root.getBoundingClientRect();
			const x = origin.left + point.x;
			const y = origin.top + point.y;
			const row = rowAt(x, y);
			const box = menu.getBoundingClientRect();
			const inside =
				x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
			if (row && !row.disabled) row.click();
			else if (!inside) close(false);
			return inside;
		},
		close,
		get open() {
			return !menu.hidden;
		},
	};
}
