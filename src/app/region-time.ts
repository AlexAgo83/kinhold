import {
	gameClock,
	HOURS_PER_DAY,
	SIMULATION_MILLISECONDS_PER_HOUR,
} from "../sim/game-clock";

/** The region's clock: real time (or the browser tests' clock) to game time, game hours and the calendar. */
export function regionTime(startingHour: number) {
	let clock: ReturnType<typeof gameClock> | undefined;
	const testClock =
		import.meta.env.MODE === "browser-test"
			? window.kinfallTestClock
			: undefined;
	const now = (real = performance.now()) => testClock?.now ?? real;
	/** Game milliseconds since arrival; 0 before the clock starts. */
	const elapsed = (real?: number) => clock?.sample(now(real)) ?? 0;
	const hours = (at = elapsed()) =>
		startingHour + at / SIMULATION_MILLISECONDS_PER_HOUR;
	return {
		now,
		elapsed,
		hours,
		start() {
			clock = gameClock(now());
		},
		setSpeed(next: Parameters<ReturnType<typeof gameClock>["setSpeed"]>[0]) {
			clock?.setSpeed(next, now());
		},
		calendar(at = elapsed()) {
			const hour = Math.floor(hours(at));
			return {
				day: 1 + Math.floor(hour / HOURS_PER_DAY),
				hour: hour % HOURS_PER_DAY,
			};
		},
	};
}
