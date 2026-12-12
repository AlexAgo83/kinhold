import {
	FIELD_STEP_MS,
	fieldTimeline,
	gameClock,
	HOURS_PER_DAY,
	SIMULATION_MILLISECONDS_PER_HOUR,
} from "../sim/game-clock";

/** The region's clock: real time (or the browser tests' clock) to game time, game hours and the calendar. */
export function regionTime(startingHour: number) {
	let clock: ReturnType<typeof gameClock> | undefined;
	const timeline = fieldTimeline();
	let running = true;
	let paintedSample = 0;
	let visualTime = 0;
	const testClock =
		import.meta.env.MODE === "browser-test"
			? window.kinfallTestClock
			: undefined;
	const now = (real = performance.now()) => testClock?.now ?? real;
	/** Game milliseconds since arrival; 0 before the clock starts. */
	const elapsed = timeline.elapsed;
	const hours = (at = elapsed()) =>
		startingHour + at / SIMULATION_MILLISECONDS_PER_HOUR;
	return {
		elapsed,
		hours,
		paintedSample: () => paintedSample,
		visualTime: () => visualTime,
		start(real?: number) {
			paintedSample = now(real);
			clock = gameClock(paintedSample);
		},
		setSpeed(
			next: Parameters<ReturnType<typeof gameClock>["setSpeed"]>[0],
			real?: number,
		) {
			running = next !== 0;
			clock?.setSpeed(next, now(real));
		},
		advance(real: number, step: (delta: number) => void) {
			if (!clock) return visualTime;
			const sample = now(real);
			const target = clock.sample(sample);
			// Publish a fake clock sample only once its effects can be observed, or the game pauses.
			const caughtUp =
				!running ||
				timeline.advance(target, (delta) => {
					step(delta);
					return running;
				});
			if (caughtUp || !running) paintedSample = sample;
			// Animate between whole steps, at most one step ahead of the simulated state.
			visualTime = Math.min(target, elapsed() + FIELD_STEP_MS);
			return visualTime;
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
