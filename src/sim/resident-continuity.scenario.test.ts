import { expect, test } from "vitest";
import { createCamp, stepCamp } from "./resident-camp";
import { pace, runFactor } from "./resident-model";

const fire = { x: 400, y: 400 };

/** The greatest distance a resident may cover in `hours`: a run at the pace it is drawn with, plus a step of slack. */
const reach = (hours: number) => pace * runFactor * hours + 0.5;

/**
 * Camp residents never jump: whatever the step, near or far, nobody covers more ground than a run allows, so
 * a resident seen again after the company was away is where its own walking put it (M-2121).
 */
test("residents move only as far as they can walk, near the company and out of sight, by day and by night", () => {
	const camp = createCamp(4101, fire, 6, 5);
	let clock = 6;
	let moves = 0;
	for (let step = 0; step < 6 * 24; step++) {
		// Seen for the first six hours of every day's twelve, out of sight for the rest, in steps of 10 minutes.
		const far = Math.floor(clock / 6) % 2 === 1;
		const before = camp.residents.map(({ x, y }) => ({ x, y }));
		const dt = 1 / 6;
		clock += dt;
		stepCamp(camp, clock, undefined, far);
		for (const [index, resident] of camp.residents.entries()) {
			const from = before[index];
			if (!from) continue;
			const moved = Math.hypot(resident.x - from.x, resident.y - from.y);
			if (moved > 0.01) moves++;
			expect(
				moved,
				`resident ${index} at ${clock.toFixed(2)} h (${resident.doing})`,
			).toBeLessThanOrEqual(reach(dt));
		}
	}
	// They did move: the day's work and the walks to the beds.
	expect(moves).toBeGreaterThan(10);
});
