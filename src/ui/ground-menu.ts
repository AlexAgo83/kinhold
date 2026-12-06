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
		clearTimeout(arming);
		arming = undefined;
		menu.classList.remove("is-armed");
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
	// The menu only catches the mouse once the pointer has rested on it: a quick next order, an orbit or a
	// drag that starts over it still reaches the scene.
	let arming: ReturnType<typeof setTimeout> | undefined;
	function hover(event: PointerEvent) {
		const box = menu.getBoundingClientRect();
		const over =
			event.clientX >= box.left &&
			event.clientX <= box.right &&
			event.clientY >= box.top &&
			event.clientY <= box.bottom;
		if (!over) {
			clearTimeout(arming);
			arming = undefined;
			menu.classList.remove("is-armed");
		} else if (!arming) {
			arming = setTimeout(() => menu.classList.add("is-armed"), 150);
		}
	}
	root.addEventListener(
		"pointerdown",
		(event) => {
			if (event.target instanceof Node && !menu.contains(event.target))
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
		close,
		get open() {
			return !menu.hidden;
		},
	};
}
