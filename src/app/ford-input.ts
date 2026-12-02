import type { CombatPoint } from "../sim/combat-types";
import { type Order, orderForShortcut } from "../ui/component-state";

export type FordAction =
	| { type: "move"; direction?: CombatPoint }
	| {
			type: "select" | "selectType" | "context";
			point: CombatPoint;
			add?: boolean;
	  }
	| { type: "box"; start: CombatPoint; end: CombatPoint; add: boolean }
	| { type: "portrait"; id: number }
	| { type: "group"; number: number; assign?: boolean; centre?: boolean }
	| { type: "order"; order: Order }
	| { type: "pause"; centre?: boolean }
	| { type: "speed" | "zoom" | "orbit"; amount: number }
	| { type: "pan"; delta: CombatPoint }
	| { type: "automatic" | "radial"; enabled: boolean }
	| { type: "rules" | "cycle" | "centre" | "rally" | "aid" | "restart" }
	| { type: "stance"; value: "hold" | "aggressive" | "guard" | "skirmish" }
	| { type: "formation"; value: "line" | "loose" };

export function bindFordInput(
	canvas: HTMLCanvasElement,
	send: (action: FordAction) => void,
	showBox: (start?: CombatPoint, end?: CombatPoint) => void,
	isEmpty: (point: CombatPoint) => boolean,
) {
	const keys = new Set<string>();
	const movement = new Set(["KeyW", "KeyA", "KeyS", "KeyD"]);
	let lastGroup: { number: number; time: number } | undefined;

	function updateMovement() {
		const x = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
		const y = Number(keys.has("KeyW")) - Number(keys.has("KeyS"));
		send({ type: "move", direction: x || y ? { x, y } : undefined });
	}

	window.addEventListener("keydown", (event) => {
		const target = event.target;
		if (
			event.defaultPrevented ||
			event.altKey ||
			event.metaKey ||
			(target instanceof HTMLElement &&
				(target.isContentEditable ||
					target.closest("input, select, textarea, dialog")))
		)
			return;
		const { code, key } = event;
		const order = orderForShortcut(key);
		const group = /^Digit[1-9]$/.test(code)
			? Number(code.slice(-1))
			: /^[1-9]$/.test(key)
				? Number(key)
				: undefined;
		let action: FordAction | undefined;
		if (group) {
			const centre =
				!event.ctrlKey &&
				lastGroup?.number === group &&
				event.timeStamp - lastGroup.time <= 300;
			if (!event.repeat)
				lastGroup =
					centre || event.ctrlKey
						? undefined
						: { number: group, time: event.timeStamp };
			action = { type: "group", number: group, assign: event.ctrlKey, centre };
		} else if (event.ctrlKey) {
			return;
		} else if (movement.has(code)) {
			event.preventDefault();
			if (!event.repeat) {
				keys.add(code);
				updateMovement();
			}
			return;
		} else if (order) {
			action = { type: "order", order };
		} else if (
			code === "Space" &&
			(!(target instanceof HTMLElement) || !target.closest("button, a"))
		) {
			action = { type: "pause", centre: true };
		} else if (key === "+" || key === "=" || key === "-") {
			action = { type: "speed", amount: key === "-" ? -1 : 1 };
		} else if (code === "KeyQ") {
			action = { type: "radial", enabled: true };
		} else if (code === "KeyR") {
			action = { type: "rules" };
		} else if (code === "Escape" && target === canvas) {
			canvas.blur();
			return;
		} else if (code === "Tab" && target === canvas && !event.shiftKey) {
			action = { type: "cycle" };
		}
		if (!action) return;
		event.preventDefault();
		if (!event.repeat) send(action);
	});
	window.addEventListener("keyup", ({ code }) => {
		if (keys.delete(code)) updateMovement();
		if (code === "KeyQ") send({ type: "radial", enabled: false });
	});
	window.addEventListener("blur", () => {
		keys.clear();
		updateMovement();
		send({ type: "radial", enabled: false });
	});

	let drag:
		| {
				pointer: number;
				button: number;
				start: CombatPoint;
				last: CombatPoint;
				moved: boolean;
				pan: boolean;
				add: boolean;
		  }
		| undefined;
	let lastClick: { point: CombatPoint; time: number } | undefined;
	function at(event: MouseEvent) {
		const bounds = canvas.getBoundingClientRect();
		return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
	}
	canvas.addEventListener("pointerdown", (event) => {
		if (drag || event.button > 2) return;
		if (event.button === 1) event.preventDefault();
		const start = at(event);
		canvas.focus({ preventScroll: true });
		canvas.setPointerCapture(event.pointerId);
		drag = {
			pointer: event.pointerId,
			button: event.button,
			start,
			last: start,
			moved: false,
			pan: event.button === 2 && isEmpty(start),
			add: event.shiftKey,
		};
	});
	canvas.addEventListener("pointermove", (event) => {
		if (!drag || drag.pointer !== event.pointerId) return;
		const end = at(event);
		if (
			!drag.moved &&
			Math.hypot(end.x - drag.start.x, end.y - drag.start.y) < 5
		)
			return;
		drag.moved = true;
		const delta = { x: end.x - drag.last.x, y: end.y - drag.last.y };
		drag.last = end;
		if (drag.button === 1) send({ type: "orbit", amount: delta.x });
		if (drag.pan) send({ type: "pan", delta });
		if (drag.button === 0) showBox(drag.start, end);
	});
	canvas.addEventListener("pointerup", (event) => {
		if (!drag || drag.pointer !== event.pointerId) return;
		const current = drag;
		drag = undefined;
		showBox();
		const point = at(event);
		if (current.button === 0) {
			const double =
				lastClick &&
				event.timeStamp - lastClick.time < 300 &&
				Math.hypot(point.x - lastClick.point.x, point.y - lastClick.point.y) <
					8;
			if (current.moved)
				send({
					type: "box",
					start: current.start,
					end: point,
					add: current.add,
				});
			else
				send({
					type: double ? "selectType" : "select",
					point,
					add: current.add,
				});
			lastClick =
				current.moved || double ? undefined : { point, time: event.timeStamp };
		}
		if (current.button === 2 && !current.moved)
			send({ type: "context", point });
	});
	function cancel(event: PointerEvent) {
		if (drag?.pointer !== event.pointerId) return;
		drag = undefined;
		showBox();
	}
	canvas.addEventListener("pointercancel", cancel);
	canvas.addEventListener("lostpointercapture", cancel);
	canvas.addEventListener("contextmenu", (event) => event.preventDefault());
	canvas.addEventListener(
		"wheel",
		(event) => {
			event.preventDefault();
			const pixels =
				event.deltaMode === 1
					? 16
					: event.deltaMode === 2
						? canvas.clientHeight
						: 1;
			send({ type: "zoom", amount: event.deltaY * pixels });
		},
		{ passive: false },
	);
}
