import type { CombatPoint } from "../sim/combat-types";

const fieldLimit = 25;
const minimum = 4;
const maximum = 120;
const clamp = (value: number, min: number, max: number) =>
	Math.max(min, Math.min(max, value));

export function createFerryCamera(
	initial: CombatPoint,
	side: number,
	reducedMotion: boolean,
) {
	let focus = { ...initial };
	let distance = 16;
	let zoomGoal = distance;
	let zoomFrom = distance;
	let zoomTime = 250;
	let yaw = Math.PI / 2;
	let free = false;
	let automatic = true;
	let idle = 2_000;
	let snap:
		| { from: CombatPoint; to: CombatPoint; time: number; automatic: boolean }
		| undefined;
	let cue: { point: CombatPoint; time: number } | undefined;
	let needsFrame = true;

	function zoom(next: number) {
		zoomFrom = distance;
		zoomGoal = clamp(next, minimum, maximum);
		zoomTime = 0;
	}

	function touch() {
		idle = 0;
		if (snap?.automatic) {
			zoomGoal = distance;
			zoomTime = 250;
		}
		snap = undefined;
		cue = undefined;
		needsFrame = true;
	}

	function centre(point: CombatPoint, automatic = false) {
		free = false;
		snap = { from: { ...focus }, to: point, time: 0, automatic };
		needsFrame = true;
	}

	return {
		get command() {
			return zoomGoal >= fieldLimit;
		},
		setReducedMotion(value: boolean) {
			if (value && cue) {
				cue = undefined;
				needsFrame = true;
			}
			reducedMotion = value;
		},
		setAutomatic(value: boolean) {
			automatic = value;
			if (!value) {
				if (snap?.automatic) {
					snap = undefined;
					zoomGoal = distance;
					zoomTime = 250;
				}
				cue = undefined;
				needsFrame = true;
			}
		},
		zoom(amount: number) {
			touch();
			const next = clamp(
				zoomGoal * Math.exp(amount * 0.0015),
				minimum,
				maximum,
			);
			if (next < fieldLimit) free = false;
			zoom(next);
		},
		orbit(dx: number) {
			touch();
			yaw += dx * 0.008;
		},
		pan(dx: number, dy: number, viewHeight: number) {
			if (zoomGoal < fieldLimit) return;
			touch();
			free = true;
			const scale = distance / Math.max(1, viewHeight);
			focus.x = clamp(
				focus.x + (Math.cos(yaw) * dx + Math.sin(yaw) * dy) * scale,
				0,
				side,
			);
			focus.y = clamp(
				focus.y + (-Math.sin(yaw) * dx + Math.cos(yaw) * dy) * scale,
				0,
				side,
			);
		},
		centre(point: CombatPoint) {
			touch();
			centre(point);
		},
		direction(horizontal: number, vertical: number) {
			return {
				x: Math.round(Math.cos(yaw) * -horizontal + Math.sin(yaw) * vertical),
				y: Math.round(Math.sin(yaw) * horizontal + Math.cos(yaw) * vertical),
			};
		},
		frameFight(points: readonly CombatPoint[]) {
			if (!automatic || idle < 2_000 || points.length < 2) return;
			const xs = points.map(({ x }) => x);
			const ys = points.map(({ y }) => y);
			const left = Math.min(...xs);
			const top = Math.min(...ys);
			const width = Math.max(...xs) - left;
			const height = Math.max(...ys) - top;
			const point = { x: left + width / 2, y: top + height / 2 };
			centre(point, true);
			zoom(Math.max(zoomGoal, fieldLimit, Math.hypot(width, height) * 2.4));
		},
		nudge(point: CombatPoint) {
			if (automatic && idle >= 2_000 && !reducedMotion)
				cue = { point, time: 0 };
		},
		update(ms: number, character: CombatPoint, squad: CombatPoint) {
			const previous = focus;
			const previousDistance = distance;
			const wasCued = Boolean(cue);
			idle += ms;
			zoomTime = reducedMotion ? 250 : Math.min(250, zoomTime + ms);
			distance = zoomGoal + (zoomFrom - zoomGoal) * (1 - zoomTime / 250) ** 3;
			if (snap) {
				snap.time += ms;
				const t = reducedMotion ? 1 : Math.min(1, snap.time / 400);
				const eased = 1 - (1 - t) ** 3;
				const arc = Math.sin(Math.PI * t) * 0.12;
				focus = {
					x:
						snap.from.x +
						(snap.to.x - snap.from.x) * eased -
						(snap.to.y - snap.from.y) * arc,
					y:
						snap.from.y +
						(snap.to.y - snap.from.y) * eased +
						(snap.to.x - snap.from.x) * arc,
				};
				if (t === 1) snap = undefined;
			} else if (automatic && !free) {
				const target = distance < fieldLimit ? character : squad;
				const blend = reducedMotion ? 1 : 1 - Math.exp(-ms / 300);
				focus = {
					x:
						Math.abs(target.x - focus.x) < 0.005
							? target.x
							: focus.x + (target.x - focus.x) * blend,
					y:
						Math.abs(target.y - focus.y) < 0.005
							? target.y
							: focus.y + (target.y - focus.y) * blend,
				};
			}
			let target = focus;
			if (cue) {
				cue.time += ms;
				const t = Math.min(1, cue.time / 1_000);
				const weight = Math.sin(Math.PI * t) * 0.22;
				target = {
					x: focus.x + (cue.point.x - focus.x) * weight,
					y: focus.y + (cue.point.y - focus.y) * weight,
				};
				if (t === 1) cue = undefined;
			}
			const pitch =
				((distance < fieldLimit
					? 15 + 40 * ((distance - minimum) / (fieldLimit - minimum)) ** 2.5
					: 55 + (20 * (distance - fieldLimit)) / (maximum - fieldLimit)) *
					Math.PI) /
				180;
			const changed =
				needsFrame ||
				wasCued ||
				previous.x !== focus.x ||
				previous.y !== focus.y ||
				previousDistance !== distance;
			needsFrame = false;
			return { target, distance, pitch, yaw, changed };
		},
	};
}
