import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { hudPanel } from "./region-hud-panels";

export type GroundAction =
	| "go"
	| "gather"
	| "work"
	| "wait"
	| "rest"
	| "lie"
	| "campfire"
	| "holdHere"
	| "fallBack"
	| "examine";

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
	{ action: "rest", label: "hudRest", hint: "hudRestKey" },
	{ action: "lie", label: "hudLie", hint: "hudLieKey" },
	{ action: "campfire", label: "hudLightFire", hint: "hudLightFireHint" },
	{ action: "holdHere", label: "hudHoldHere", hint: "hudCombatOrder" },
	{ action: "fallBack", label: "hudFallBack", hint: "hudCombatOrder" },
	{ action: "examine", label: "hudExamine", hint: "hudDefaultAction" },
];

/** The actions bare ground offers. */
export const groundDefaults: readonly GroundAction[] = [
	"go",
	"gather",
	"work",
	"wait",
	"rest",
	"lie",
	"holdHere",
	"fallBack",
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
	// A press anywhere outside the menu closes it and carries on to the scene: an orbit, a drag or a new
	// right click (which opens the menu again at the new spot) all work as if the menu were not there.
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
			// Nothing on bare ground can be examined; a fire is offered only when it can be lit.
			allowed: ReadonlySet<GroundAction> = new Set(groundDefaults),
		) {
			heading.textContent = title;
			for (const control of buttons) {
				const action = control.dataset.action as GroundAction;
				control.disabled = !allowed.has(action);
				// The fire shows only when it can be lit, rather than greyed out every time.
				control.hidden = action === "campfire" && control.disabled;
			}
			buttons[0]?.classList.add("kf-ground-menu__default");
			menu.replaceChildren(heading, ...buttons);
			menu.hidden = false;
			const scale = Number(getComputedStyle(menu).zoom) || 1;
			const maxX = innerWidth / scale - menu.offsetWidth;
			const maxY = innerHeight / scale - menu.offsetHeight;
			menu.style.left = `${Math.max(0, Math.min(point.x / scale, maxX))}px`;
			menu.style.top = `${Math.max(0, Math.min(point.y / scale, maxY))}px`;
			window.addEventListener("keydown", keys, true);
		},
		close,
		get open() {
			return !menu.hidden;
		},
	};
}
