import type { CombatPoint } from "../sim/combat-types";

const fieldLimit = 25;
const minimum = 5;
const maximum = 120;
const clamp = (value: number, min: number, max: number) =>
	Math.max(min, Math.min(max, value));

/** A free strategy camera: the player moves it, nothing pulls it away. */
export function createFordCamera(
	initial: CombatPoint,
	side: number,
	reducedMotion: boolean,
) {
	let focus = { ...initial };
	let distance = 22;
	let zoomGoal = distance;
	let yaw = Math.PI / 2;
	let yawGoal = yaw;
	let keys = { x: 0, y: 0, turn: 0 };
	let velocity = { x: 0, y: 0 };
	let snap: { from: CombatPoint; to: CombatPoint; time: number } | undefined;
	let needsFrame = true;

	function move(dx: number, dy: number) {
		// dx: screen right, dy: screen down, in metres.
		const right = { x: -Math.cos(yaw), y: Math.sin(yaw) };
		const forward = { x: Math.sin(yaw), y: Math.cos(yaw) };
		focus = {
			x: clamp(focus.x + right.x * dx - forward.x * dy, 0, side),
			y: clamp(focus.y + right.y * dx - forward.y * dy, 0, side),
		};
		snap = undefined;
		needsFrame = true;
	}

	return {
		get command() {
			return zoomGoal >= fieldLimit;
		},
		setReducedMotion(value: boolean) {
			reducedMotion = value;
		},
		setAutomatic(_value: boolean) {},
		/** Wheel or pinch: positive zooms out. */
		zoom(amount: number) {
			zoomGoal = clamp(zoomGoal * Math.exp(amount * 0.0015), minimum, maximum);
			needsFrame = true;
		},
		/** Drag rotation in pixels. */
		orbit(dx: number) {
			yawGoal += dx * 0.008;
			needsFrame = true;
		},
		/** Drag or two-finger pan in pixels: the ground follows the pointer. */
		pan(dx: number, dy: number, viewHeight: number) {
			const scale = (distance * 1.1) / Math.max(1, viewHeight);
			move(-dx * scale, -dy * scale);
		},
		/** Held keys: x right, y up (screen), turn clockwise; each -1, 0 or 1. */
		keys(x: number, y: number, turn: number) {
			keys = { x, y, turn };
			needsFrame = true;
		},
		centre(point: CombatPoint) {
			snap = { from: { ...focus }, to: { ...point }, time: 0 };
			needsFrame = true;
		},
		direction(horizontal: number, vertical: number) {
			return {
				x: Math.round(Math.cos(yaw) * -horizontal + Math.sin(yaw) * vertical),
				y: Math.round(Math.sin(yaw) * horizontal + Math.cos(yaw) * vertical),
			};
		},
		frameFight(_points: readonly CombatPoint[]) {},
		nudge(_point: CombatPoint) {},
		update(ms: number, _character?: CombatPoint, _squad?: CombatPoint) {
			const previous = { ...focus, distance, yaw };
			const seconds = Math.min(0.05, ms / 1000);
			// Keyboard pan with a short ease in and out, faster when zoomed out.
			const speed = 4 + distance * 0.75;
			const ease = reducedMotion ? 1 : 1 - Math.exp(-seconds / 0.08);
			velocity = {
				x: velocity.x + (keys.x * speed - velocity.x) * ease,
				y: velocity.y + (keys.y * speed - velocity.y) * ease,
			};
			if (Math.abs(velocity.x) < 0.01) velocity.x = 0;
			if (Math.abs(velocity.y) < 0.01) velocity.y = 0;
			if (velocity.x || velocity.y)
				move(velocity.x * seconds, -velocity.y * seconds);
			yawGoal += keys.turn * 1.8 * seconds;
			const blend = reducedMotion ? 1 : 1 - Math.exp(-seconds / 0.09);
			yaw += (yawGoal - yaw) * blend;
			if (Math.abs(yawGoal - yaw) < 0.0005) yaw = yawGoal;
			distance += (zoomGoal - distance) * blend;
			if (Math.abs(zoomGoal - distance) < 0.005) distance = zoomGoal;
			if (snap) {
				snap.time += ms;
				const t = reducedMotion ? 1 : Math.min(1, snap.time / 450);
				const eased = 1 - (1 - t) ** 3;
				focus = {
					x: snap.from.x + (snap.to.x - snap.from.x) * eased,
					y: snap.from.y + (snap.to.y - snap.from.y) * eased,
				};
				if (t === 1) snap = undefined;
			}
			const pitch =
				((distance < fieldLimit
					? 22 + 33 * ((distance - minimum) / (fieldLimit - minimum)) ** 1.6
					: 55 + (20 * (distance - fieldLimit)) / (maximum - fieldLimit)) *
					Math.PI) /
				180;
			const changed =
				needsFrame ||
				previous.x !== focus.x ||
				previous.y !== focus.y ||
				previous.distance !== distance ||
				previous.yaw !== yaw;
			needsFrame =
				Boolean(snap) || keys.x !== 0 || keys.y !== 0 || keys.turn !== 0;
			return { target: focus, distance, pitch, yaw, changed };
		},
	};
}
