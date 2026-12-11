import { expect, test } from "vitest";
import { windAt } from "./world-wind";

// Three game days of the wind at 0.01 h steps: 7,200 samples, too many for a unit test under load.
test("the wind stays between calm and a strong gust and never jumps, even at midnight", () => {
	let last = windAt(0);
	let turn = 0;
	let step = 0;
	let lowest = 1;
	let highest = 0;
	for (let hours = 0.01; hours < 72; hours += 0.01) {
		const wind = windAt(hours);
		const change = Math.atan2(
			Math.sin(wind.direction - last.direction),
			Math.cos(wind.direction - last.direction),
		);
		turn = Math.max(turn, Math.abs(change));
		step = Math.max(step, Math.abs(wind.strength - last.strength));
		lowest = Math.min(lowest, wind.strength);
		highest = Math.max(highest, wind.strength);
		last = wind;
	}
	expect(lowest).toBeGreaterThanOrEqual(0);
	expect(highest).toBeLessThanOrEqual(1);
	expect(turn).toBeLessThan(0.05);
	// A gust rises over a few seconds: at most a tenth in 0.6 game minutes.
	expect(step).toBeLessThan(0.1);
});
