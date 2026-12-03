import type { CombatPoint } from "../sim/combat-types";

export type FordAction =
	| { type: "camera"; x: number; y: number; turn: number }
	| { type: "select"; point: CombatPoint; add?: boolean; double?: boolean }
	| { type: "command"; point: CombatPoint; queue?: boolean }
	| { type: "box"; start: CombatPoint; end: CombatPoint; add: boolean }
	| { type: "group"; number: number; assign?: boolean }
	| { type: "pause" }
	| { type: "speed"; value: number }
	| { type: "zoom"; amount: number }
	| { type: "orbit"; amount: number; tilt?: number }
	| { type: "pan"; delta: CombatPoint }
	| { type: "centre" | "selectAll" | "freeCamera" };

// Physical key codes, so ZQSD on AZERTY and WASD on QWERTY are the same keys.
const pan: Record<string, [number, number]> = {
	KeyW: [0, 1],
	ArrowUp: [0, 1],
	KeyS: [0, -1],
	ArrowDown: [0, -1],
	KeyA: [-1, 0],
	ArrowLeft: [-1, 0],
	KeyD: [1, 0],
	ArrowRight: [1, 0],
};
// Q and E on QWERTY are A and E on AZERTY.
const turn: Record<string, number> = { KeyQ: -1, KeyE: 1 };

export function bindFordInput(
	canvas: HTMLCanvasElement,
	send: (action: FordAction) => void,
	showBox: (start?: CombatPoint, end?: CombatPoint) => void,
) {
	const held = new Set<string>();
	function updateCamera() {
		let x = 0;
		let y = 0;
		let spin = 0;
		for (const code of held) {
			const step = pan[code];
			if (step) {
				x += step[0];
				y += step[1];
			}
			spin += turn[code] ?? 0;
		}
		send({
			type: "camera",
			x: Math.sign(x),
			y: Math.sign(y),
			turn: Math.sign(spin),
		});
	}

	window.addEventListener("keydown", (event) => {
		const target = event.target;
		if (
			event.defaultPrevented ||
			event.metaKey ||
			event.altKey ||
			(target instanceof HTMLElement &&
				(target.isContentEditable ||
					target.closest("input, select, textarea, dialog")))
		)
			return;
		const { code } = event;
		if (!event.ctrlKey && (code in pan || code in turn)) {
			event.preventDefault();
			if (!held.has(code)) {
				held.add(code);
				updateCamera();
			}
			return;
		}
		let action: FordAction | undefined;
		const digit = /^Digit([1-9])$/.exec(code)?.[1];
		if (digit)
			action = { type: "group", number: Number(digit), assign: event.ctrlKey };
		else if (event.ctrlKey && code === "KeyA") action = { type: "selectAll" };
		else if (event.ctrlKey) return;
		else if (
			code === "Space" &&
			!(target instanceof HTMLElement && target.closest("button, a"))
		)
			action = { type: "pause" };
		else if (code === "KeyF" || code === "Home") action = { type: "centre" };
		else if (code === "KeyC") action = { type: "freeCamera" };
		else if (code === "Digit0" || code === "Backquote")
			action = { type: "speed", value: 0 };
		else if (code === "F1") action = { type: "speed", value: 1 };
		else if (code === "F2") action = { type: "speed", value: 2 };
		else if (code === "F3") action = { type: "speed", value: 3 };
		if (!action) return;
		event.preventDefault();
		if (!event.repeat) send(action);
	});
	window.addEventListener("keyup", ({ code }) => {
		if (held.delete(code)) updateCamera();
	});
	window.addEventListener("blur", () => {
		held.clear();
		updateCamera();
	});

	let drag:
		| {
				pointer: number;
				button: number;
				rotate: boolean;
				start: CombatPoint;
				last: CombatPoint;
				moved: boolean;
				add: boolean;
				queue: boolean;
		  }
		| undefined;
	let lastClick: { point: CombatPoint; time: number } | undefined;
	function at(event: MouseEvent) {
		const bounds = canvas.getBoundingClientRect();
		return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
	}
	canvas.addEventListener("pointerdown", (event) => {
		if (drag || event.button > 2) return;
		event.preventDefault();
		const start = at(event);
		canvas.focus({ preventScroll: true });
		canvas.setPointerCapture(event.pointerId);
		drag = {
			pointer: event.pointerId,
			button: event.button,
			// Middle drag, or Alt/Option with a primary drag, rotates: trackpads have no middle button.
			rotate: event.button === 1 || (event.button === 0 && event.altKey),
			start,
			last: start,
			moved: false,
			add: event.shiftKey,
			queue: event.shiftKey,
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
		if (drag.rotate) send({ type: "orbit", amount: delta.x, tilt: delta.y });
		else if (drag.button === 2) send({ type: "pan", delta });
		else if (drag.button === 0) showBox(drag.start, end);
	});
	canvas.addEventListener("pointerup", (event) => {
		if (!drag || drag.pointer !== event.pointerId) return;
		const current = drag;
		drag = undefined;
		showBox();
		const point = at(event);
		if (current.rotate) return;
		if (current.button === 0) {
			if (current.moved) {
				send({
					type: "box",
					start: current.start,
					end: point,
					add: current.add,
				});
				lastClick = undefined;
				return;
			}
			const double =
				lastClick !== undefined &&
				event.timeStamp - lastClick.time < 320 &&
				Math.hypot(point.x - lastClick.point.x, point.y - lastClick.point.y) <
					8;
			send({ type: "select", point, add: current.add, double });
			lastClick = double ? undefined : { point, time: event.timeStamp };
		}
		if (current.button === 2 && !current.moved)
			send({ type: "command", point, queue: current.queue });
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
			const unit =
				event.deltaMode === 1
					? 16
					: event.deltaMode === 2
						? canvas.clientHeight
						: 1;
			const kind = classifyWheel(event);
			if (kind === "pinch")
				send({ type: "zoom", amount: event.deltaY * unit * 4 });
			else if (kind === "scroll")
				send({ type: "pan", delta: { x: -event.deltaX, y: -event.deltaY } });
			else send({ type: "zoom", amount: event.deltaY * unit });
		},
		{ passive: false },
	);
}

/**
 * Browsers report a trackpad pinch as a wheel event with ctrlKey. A trackpad scrolls in fine
 * pixel steps and often sideways; a mouse wheel in coarse notches.
 */
export function classifyWheel(event: {
	ctrlKey: boolean;
	deltaMode: number;
	deltaX: number;
	deltaY: number;
}) {
	if (event.ctrlKey) return "pinch";
	return event.deltaMode === 0 &&
		(event.deltaX !== 0 ||
			Math.abs(event.deltaY) < 40 ||
			!Number.isInteger(event.deltaY))
		? "scroll"
		: "wheel";
}
