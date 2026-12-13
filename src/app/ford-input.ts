import type { createFordCamera } from "../render/ford-camera";
import type { FieldOrder, Gait, GameSpeed } from "../sim/field-orders";
import type { MapPoint } from "../sim/point";

export type FordAction =
	| { type: "camera"; x: number; y: number; turn: number; fast: boolean }
	| { type: "select"; point: MapPoint; add?: boolean; double?: boolean }
	| { type: "command"; point: MapPoint; queue?: boolean; hold?: boolean }
	| { type: "box"; start: MapPoint; end: MapPoint; add: boolean }
	| { type: "group"; number: number; assign?: boolean }
	| {
			type: "pause" | "cancel" | "attach" | "sheet" | "journal" | "performance";
	  }
	| { type: "order"; order: FieldOrder }
	| { type: "gait"; gait: Gait }
	| { type: "fight"; stance: "attack" | "hold" | "flee" }
	| { type: "speed"; value: GameSpeed }
	| { type: "zoom"; amount: number }
	| { type: "orbit"; amount: number; tilt?: number }
	| { type: "pan"; delta: MapPoint }
	| { type: "centre" | "selectAll" | "freeCamera" | "map" };

// Arrow keys always move the view; the letters come from the player's key settings.
/** How long a right press must stay put (milliseconds) to open the actions instead of giving the default order. */
const holdDelay = 350;

const arrows: Record<string, [number, number]> = {
	ArrowUp: [0, 1],
	ArrowDown: [0, -1],
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
};

/** Physical key codes for the rebindable actions; read live, so a change in settings applies at once. */
export type FordKeys = Readonly<
	Record<
		| "up"
		| "down"
		| "left"
		| "right"
		| "turnLeft"
		| "turnRight"
		| "centre"
		| "freeCamera"
		| "map"
		| "pause",
		string
	>
>;

export function bindFordInput(
	canvas: HTMLCanvasElement,
	send: (action: FordAction) => void,
	showBox: (start?: MapPoint, end?: MapPoint) => void,
	keys: FordKeys,
) {
	const pan = (code: string): [number, number] | undefined =>
		arrows[code] ??
		(code === keys.up
			? [0, 1]
			: code === keys.down
				? [0, -1]
				: code === keys.left
					? [-1, 0]
					: code === keys.right
						? [1, 0]
						: undefined);
	const turn = (code: string) =>
		code === keys.turnLeft ? -1 : code === keys.turnRight ? 1 : 0;
	const held = new Set<string>();
	/** Shift held: the keyboard pan runs at twice the speed. Turning is not affected. */
	let fast = false;
	function updateCamera() {
		let x = 0;
		let y = 0;
		let spin = 0;
		for (const code of held) {
			const step = pan(code);
			if (step) {
				x += step[0];
				y += step[1];
			}
			spin += turn(code);
		}
		send({
			type: "camera",
			x: Math.sign(x),
			y: Math.sign(y),
			turn: Math.sign(spin),
			fast,
		});
	}

	/** Follows the Shift key on every key event, so a pan key pressed while Shift is already down is fast at once. */
	function followShift(shift: boolean) {
		if (shift === fast) return;
		fast = shift;
		if (held.size) updateCamera();
	}

	window.addEventListener("keydown", (event) => {
		followShift(event.shiftKey === true);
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
		if (
			!event.ctrlKey &&
			(code === "Space" || event.key.toLowerCase() === "p")
		) {
			event.preventDefault();
			if (!event.repeat)
				send({ type: code === "Space" ? "pause" : "performance" });
			return;
		}
		if (!event.ctrlKey && code === "KeyI") {
			event.preventDefault();
			if (!event.repeat) {
				if (held.size) {
					held.clear();
					updateCamera();
				}
				send({ type: "sheet" });
			}
			return;
		}
		if (!event.ctrlKey && code === "KeyJ") {
			event.preventDefault();
			if (!event.repeat) send({ type: "journal" });
			return;
		}
		if (!event.ctrlKey && (pan(code) || turn(code))) {
			event.preventDefault();
			if (!held.has(code)) {
				held.add(code);
				updateCamera();
			}
			return;
		}
		let action: FordAction | undefined;
		// Key 0 is the tenth tile of the company.
		const digit = /^Digit([0-9])$/.exec(code)?.[1];
		if (digit)
			action = {
				type: "group",
				number: Number(digit) || 10,
				assign: event.ctrlKey,
			};
		else if (event.ctrlKey && event.key.toLowerCase() === "a")
			action = { type: "selectAll" };
		else if (event.ctrlKey) return;
		else if (
			code === keys.pause &&
			!(target instanceof HTMLElement && target.closest("button, a"))
		)
			action = { type: "pause" };
		else if (code === keys.centre) action = { type: "attach" };
		else if (code === "Home") action = { type: "centre" };
		else if (code === keys.freeCamera) action = { type: "freeCamera" };
		else if (code === keys.map) action = { type: "map" };
		else if (code === "Backquote") action = { type: "speed", value: 0 };
		else if (code === "Escape") action = { type: "cancel" };
		else if (code === "F1") action = { type: "speed", value: 1 };
		else if (code === "F2") action = { type: "speed", value: 2 };
		else if (code === "F3") action = { type: "speed", value: 3 };
		else if (code === "F4") action = { type: "speed", value: 10 };
		else if (code === "KeyV") action = { type: "gait", gait: "sneak" };
		else if (code === "KeyX") action = { type: "gait", gait: "walk" };
		else if (code === "KeyR") action = { type: "gait", gait: "run" };
		else if (code === "KeyB") action = { type: "fight", stance: "attack" };
		else if (code === "KeyK") action = { type: "fight", stance: "hold" };
		else if (code === "KeyU") action = { type: "fight", stance: "flee" };
		else if (code === "KeyG") action = { type: "order", order: "gather" };
		else if (code === "KeyT") action = { type: "order", order: "work" };
		else if (code === "KeyH") action = { type: "order", order: "wait" };
		else if (code === "KeyN") action = { type: "order", order: "rest" };
		else if (code === "KeyL") action = { type: "order", order: "lie" };
		if (!action) return;
		event.preventDefault();
		if (event.repeat) return;
		if (action.type === "cancel" && held.size) {
			held.clear();
			updateCamera();
		}
		send(action);
	});
	window.addEventListener("keyup", (event) => {
		followShift(event.shiftKey === true);
		if (held.delete(event.code)) updateCamera();
	});
	window.addEventListener("blur", () => {
		held.clear();
		fast = false;
		updateCamera();
	});

	let drag:
		| {
				pointer: number;
				button: number;
				rotate: boolean;
				start: MapPoint;
				last: MapPoint;
				moved: boolean;
				add: boolean;
				queue: boolean;
				held: boolean;
				down: number;
				timer?: number;
		  }
		| undefined;
	let lastClick: { point: MapPoint; time: number } | undefined;
	function at(event: MouseEvent) {
		const bounds = canvas.getBoundingClientRect();
		return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
	}
	canvas.addEventListener("pointerdown", (event) => {
		// A press of the same pointer means its last release never reached the canvas (a menu opened under it).
		if (drag?.pointer === event.pointerId) {
			window.clearTimeout(drag.timer);
			drag = undefined;
		}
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
			held: false,
			down: event.timeStamp,
		};
		// A right press held in place opens the actions at the press point; a short one is the default action.
		if (event.button === 2 && !event.shiftKey) {
			const press = drag;
			press.timer = window.setTimeout(() => {
				if (drag !== press || press.moved) return;
				press.held = true;
				send({ type: "command", point: press.start, hold: true });
			}, holdDelay);
		}
	});
	canvas.addEventListener("pointermove", (event) => {
		if (!drag || drag.pointer !== event.pointerId) return;
		// No button held any more: the release landed elsewhere, so this is no drag and must not pan.
		if (event.buttons === 0) {
			window.clearTimeout(drag.timer);
			drag = undefined;
			return;
		}
		const end = at(event);
		if (
			!drag.moved &&
			Math.hypot(end.x - drag.start.x, end.y - drag.start.y) < 5
		)
			return;
		drag.moved = true;
		window.clearTimeout(drag.timer);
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
		window.clearTimeout(current.timer);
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
		if (current.button === 2 && !current.moved) {
			// The press was short but a busy page ran the timer late: take the menu back and give the order.
			const late = current.held && event.timeStamp - current.down < holdDelay;
			if (late) send({ type: "cancel" });
			if (late || !current.held)
				send({ type: "command", point, queue: current.queue });
		}
	});
	function cancel(event: PointerEvent) {
		if (drag?.pointer !== event.pointerId) return;
		window.clearTimeout(drag.timer);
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

/** Apply the field camera actions before dispatching selection and orders. */
export function driveFieldCamera(
	rig: ReturnType<typeof createFordCamera>,
	action: FordAction,
	height: number,
	centre: () => MapPoint,
) {
	switch (action.type) {
		case "camera":
			rig.keys(action.x, action.y, action.turn, action.fast);
			return true;
		case "zoom":
			rig.zoom(action.amount);
			return true;
		case "orbit":
			rig.orbit(action.amount, action.tilt);
			return true;
		case "pan":
			rig.pan(action.delta.x, action.delta.y, height);
			return true;
		case "centre":
			rig.centre(centre(), true);
			return true;
		case "freeCamera":
			rig.toggleFree();
			return true;
		default:
			return false;
	}
}

export function insideSelection(
	point: MapPoint,
	start: MapPoint,
	end: MapPoint,
) {
	return (
		point.x >= Math.min(start.x, end.x) &&
		point.x <= Math.max(start.x, end.x) &&
		point.y >= Math.min(start.y, end.y) &&
		point.y <= Math.max(start.y, end.y)
	);
}
