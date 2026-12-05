import type { GameSpeed } from "./field-orders";

const TICK_MICROSECONDS = 500_000;
const TICKS_PER_HOUR = 40;
export const SIMULATION_MILLISECONDS_PER_HOUR =
	(TICK_MICROSECONDS * TICKS_PER_HOUR) / 1000;
const REAL_MILLISECONDS_PER_HOUR = 60_000;
export const HOURS_PER_DAY = 24;
/** Real milliseconds per simulation millisecond: travel keeps real-world speeds on screen. */
export const REAL_PER_SIMULATION =
	REAL_MILLISECONDS_PER_HOUR / SIMULATION_MILLISECONDS_PER_HOUR;

export function gameClock(start: number) {
	let speed: GameSpeed = 1;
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
		setSpeed(next: GameSpeed, now: number) {
			game = sample(now);
			last = now;
			speed = next;
		},
	};
}
