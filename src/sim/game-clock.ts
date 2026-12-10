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
