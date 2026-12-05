/** One simulation tick, in microseconds: 40 ticks make an in-game hour. */
export const TICK_MICROSECONDS = 500_000;
export const TICKS_PER_HOUR = 40;
export const HOURS_PER_DAY = 24;

import type { GameSpeed } from "./field-orders";

export function gameClock(start: number) {
	let speed: GameSpeed = 1;
	let last = start;
	let game = 0;
	function sample(now: number) {
		return game + (now - last) * speed;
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
