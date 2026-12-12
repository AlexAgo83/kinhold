import type { GameSpeed } from "./field-orders";

const TICK_MICROSECONDS = 500_000;
const TICKS_PER_HOUR = 40;
export const SIMULATION_MILLISECONDS_PER_HOUR =
	(TICK_MICROSECONDS * TICKS_PER_HOUR) / 1000;
export const REAL_MILLISECONDS_PER_HOUR = 60_000;
export const HOURS_PER_DAY = 24;
/** Real milliseconds per simulation millisecond: travel keeps real-world speeds on screen. */
export const REAL_PER_SIMULATION =
	REAL_MILLISECONDS_PER_HOUR / SIMULATION_MILLISECONDS_PER_HOUR;

/** How fast time runs while the whole company rests: eight hours of sleep pass in under half a minute. */
export const SLEEP_SPEED = 20;

/** Field movement and combat share a 50 ms simulation step at every running speed. */
export const FIELD_STEP_MS = 50;
export const MAX_FIELD_STEPS_PER_FRAME = 40;

/** Consume whole steps in order. The absolute target keeps any unprocessed time for later frames. */
export function fieldTimeline() {
	let elapsed = 0;
	return {
		elapsed: () => elapsed,
		advance(target: number, step: (delta: number) => boolean) {
			for (
				let count = 0;
				count < MAX_FIELD_STEPS_PER_FRAME && elapsed + FIELD_STEP_MS <= target;
				count++
			) {
				elapsed += FIELD_STEP_MS;
				if (!step(FIELD_STEP_MS)) break;
			}
			return elapsed + FIELD_STEP_MS > target;
		},
	};
}

export function gameClock(start: number) {
	let speed: number = 1;
	let last = start;
	let game = 0;
	function sample(now: number) {
		// Keep the simulation time base used by movement and the calendar.
		return (
			game +
			(now - last) *
				speed *
				(SIMULATION_MILLISECONDS_PER_HOUR / REAL_MILLISECONDS_PER_HOUR)
		);
	}
	return {
		sample,
		setSpeed(next: GameSpeed | typeof SLEEP_SPEED, now: number) {
			game = sample(now);
			last = now;
			speed = next;
		},
	};
}
