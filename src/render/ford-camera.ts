import type { MapPoint } from "../sim/point";

const fieldLimit = 25;
const minimum = 5;
const maximum = 120;
/** In the free camera the player can come down to about eye level. */
const freeMinimum = 1.5;
const degrees = Math.PI / 180;
/** The keyboard pan runs this many times faster while Shift is held. */
const fastPan = 2;
const clamp = (value: number, min: number, max: number) =>
	Math.max(min, Math.min(max, value));

/** Strategic view: closer means lower, farther means more from above. */
function strategicPitch(distance: number) {
	const d = clamp(distance, minimum, maximum);
	return (
		(d < fieldLimit
			? 22 + 33 * ((d - minimum) / (fieldLimit - minimum)) ** 1.6
			: 55 + (20 * (d - fieldLimit)) / (maximum - fieldLimit)) * degrees
	);
}

/** What a save keeps of the camera: where it looks, how far, which way, and how it is tilted. */
export type CameraView = {
	x: number;
	y: number;
	zoom: number;
	yaw: number;
	pitch: number;
	free: boolean;
	attached: boolean;
};

/** A strategy camera that follows the company only when attached. */
export function createFordCamera(
	initial: MapPoint,
	side: number,
	reducedMotion: boolean,
	minimumPosition = 0,
) {
	let attached = false;
	let focus = { ...initial };
	let distance = 14;
	let zoomGoal = distance;
	let yaw = Math.PI / 2;
	let yawGoal = yaw;
	let keys = { x: 0, y: 0, turn: 0, fast: false };
	let velocity = { x: 0, y: 0 };
	let snap: { from: MapPoint; to: MapPoint; time: number } | undefined;
	let holdCentre = false;
	// Free view, the default: the player tilts, down to the horizon. Strategic view: the zoom sets the tilt.
	let free = true;
	let pitch = strategicPitch(distance);
	let freePitch = pitch;
	let needsFrame = true;
	// The view to return to while the map shows the whole region from high above.
	let overview:
		| { focus: MapPoint; zoomGoal: number; free: boolean; attached: boolean }
		| undefined;

	function move(dx: number, dy: number) {
		attached = false;
		// dx: screen right, dy: screen down, in metres.
		const right = { x: -Math.cos(yaw), y: Math.sin(yaw) };
		const forward = { x: Math.sin(yaw), y: Math.cos(yaw) };
		focus = {
			x: clamp(focus.x + right.x * dx - forward.x * dy, minimumPosition, side),
			y: clamp(focus.y + right.y * dx - forward.y * dy, minimumPosition, side),
		};
		snap = undefined;
		needsFrame = true;
	}

	return {
		get attached() {
			return attached;
		},
		/** Camera bearing in radians; 0 has north at the top of the screen. */
		get yaw() {
			return yaw;
		},
		toggleAttached(point: MapPoint) {
			attached = !attached;
			if (attached) {
				velocity = { x: 0, y: 0 };
				this.centre(point);
			}
		},
		north() {
			yawGoal = Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI;
			needsFrame = true;
		},
		get command() {
			return !free && zoomGoal >= fieldLimit;
		},
		get free() {
			return free;
		},
		get overview() {
			return Boolean(overview);
		},
		/** The view to save: the one before the map was opened, if the map is open. */
		view(): CameraView {
			const home = overview ?? { focus, zoomGoal, free, attached };
			return {
				x: home.focus.x,
				y: home.focus.y,
				zoom: home.zoomGoal,
				yaw: yawGoal,
				pitch: home.free ? freePitch : pitch,
				free: home.free,
				attached: home.attached,
			};
		},
		/** Puts the camera back as a save kept it; values that make no sense are ignored. */
		restore(saved: Partial<CameraView>) {
			const number = (value: unknown): value is number =>
				typeof value === "number" && Number.isFinite(value);
			if (number(saved.x) && number(saved.y))
				focus = {
					x: clamp(saved.x, minimumPosition, side),
					y: clamp(saved.y, minimumPosition, side),
				};
			if (saved.free === false) free = false;
			if (number(saved.zoom)) {
				zoomGoal = clamp(saved.zoom, free ? freeMinimum : minimum, maximum);
				distance = zoomGoal;
			}
			if (number(saved.yaw)) yaw = yawGoal = saved.yaw;
			if (number(saved.pitch)) {
				pitch = clamp(saved.pitch, 2 * degrees, 85 * degrees);
				freePitch = pitch;
			}
			attached = saved.attached === true;
			snap = undefined;
			holdCentre = false;
			velocity = { x: 0, y: 0 };
			needsFrame = true;
		},
		/** Map view: the region's centre from `height` metres, looking almost straight down; again to return. */
		toggleOverview(centre: MapPoint, height: number) {
			if (overview) {
				({ zoomGoal, free, attached } = overview);
				snap = { from: { ...focus }, to: overview.focus, time: 0 };
				overview = undefined;
			} else {
				overview = { focus: { ...focus }, zoomGoal, free, attached };
				attached = false;
				zoomGoal = height;
				snap = { from: { ...focus }, to: { ...centre }, time: 0 };
			}
			velocity = { x: 0, y: 0 };
			needsFrame = true;
		},
		/** Switches between the strategic view and the free camera, keeping the current view. */
		toggleFree() {
			if (overview) return;
			free = !free;
			freePitch = pitch;
			if (!free) zoomGoal = clamp(zoomGoal, minimum, maximum);
			needsFrame = true;
		},
		setReducedMotion(value: boolean) {
			reducedMotion = value;
		},
		setAutomatic(_value: boolean) {},
		/** Wheel or pinch: positive zooms out. */
		zoom(amount: number) {
			if (overview) return;
			zoomGoal = clamp(
				zoomGoal * Math.exp(amount * 0.0015),
				free ? freeMinimum : minimum,
				maximum,
			);
			needsFrame = true;
		},
		/** Drag rotation in pixels; in the free camera a vertical drag tilts it. */
		orbit(dx: number, dy = 0) {
			yawGoal += dx * 0.008;
			if (free)
				freePitch = clamp(freePitch + dy * 0.005, 2 * degrees, 85 * degrees);
			needsFrame = true;
		},
		/** Drag or two-finger pan in pixels: the ground follows the pointer. */
		pan(dx: number, dy: number, viewHeight: number) {
			const scale = (distance * 1.1) / Math.max(1, viewHeight);
			move(-dx * scale, -dy * scale);
		},
		/** Held keys: x right, y up (screen), turn clockwise; each -1, 0 or 1. `fast` doubles the pan speed (Shift). */
		keys(x: number, y: number, turn: number, fast = false) {
			keys = { x, y, turn, fast };
			if (x || y) attached = false;
			needsFrame = true;
		},
		centre(point: MapPoint, detach = false, hold = false) {
			if (detach) attached = false;
			holdCentre = hold;
			velocity = { x: 0, y: 0 };
			snap = { from: { ...focus }, to: { ...point }, time: 0 };
			needsFrame = true;
		},
		/** Release a temporary centre and resume the current camera mode. */
		releaseCentre() {
			if (!holdCentre) return;
			holdCentre = false;
			snap = undefined;
		},
		direction(horizontal: number, vertical: number) {
			return {
				x: Math.round(Math.cos(yaw) * -horizontal + Math.sin(yaw) * vertical),
				y: Math.round(Math.sin(yaw) * horizontal + Math.cos(yaw) * vertical),
			};
		},
		frameFight(_points: readonly MapPoint[]) {},
		nudge(_point: MapPoint) {},
		update(ms: number, character?: MapPoint, _squad?: MapPoint) {
			const previous = { ...focus, distance, yaw };
			let trailing = false;
			const seconds = Math.min(0.05, ms / 1000);
			// Keyboard pan with a short ease in and out, faster when zoomed out.
			const speed = (3 + distance * 0.5) * (keys.fast ? fastPan : 1);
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
				if (attached && character && !holdCentre) snap.to = character;
				snap.time += ms;
				const t = reducedMotion ? 1 : Math.min(1, snap.time / 450);
				const eased = 1 - (1 - t) ** 3;
				focus = {
					x: snap.from.x + (snap.to.x - snap.from.x) * eased,
					y: snap.from.y + (snap.to.y - snap.from.y) * eased,
				};
				if (t === 1) snap = undefined;
			} else if (attached && character && !holdCentre) {
				// Trail the character with a short exponential lag: a camera nailed to it repeats every step of its motion.
				const follow = reducedMotion ? 1 : 1 - Math.exp(-seconds / 0.15);
				focus = {
					x: focus.x + (character.x - focus.x) * follow,
					y: focus.y + (character.y - focus.y) * follow,
				};
				if (Math.hypot(character.x - focus.x, character.y - focus.y) < 0.002)
					focus = { ...character };
				trailing = focus.x !== character.x || focus.y !== character.y;
			}
			const strategic = strategicPitch(distance);
			const pitchGoal = overview ? 80 * degrees : free ? freePitch : strategic;
			const previousPitch = pitch;
			pitch += (pitchGoal - pitch) * blend;
			if (Math.abs(pitchGoal - pitch) < 0.0005) pitch = pitchGoal;
			const changed =
				needsFrame ||
				previous.x !== focus.x ||
				previous.y !== focus.y ||
				previous.distance !== distance ||
				previous.yaw !== yaw ||
				previousPitch !== pitch;
			needsFrame =
				Boolean(snap) ||
				trailing ||
				keys.x !== 0 ||
				keys.y !== 0 ||
				keys.turn !== 0 ||
				pitch !== pitchGoal;
			return { target: focus, distance, pitch, yaw, changed };
		},
	};
}
