import { expect, test } from "vitest";
import { rainShare } from "./region-weather";

// 1,440 samples of the rain over three game days: too many for a unit test on a loaded runner.
test("the share never jumps between two close moments", () => {
	// The biggest jump over three game days, asserted once: an assertion per step is a call per step.
	let last = rainShare(0);
	let jump = 0;
	for (let hours = 0.05; hours < 72; hours += 0.05) {
		const share = rainShare(hours);
		jump = Math.max(jump, Math.abs(share - last));
		last = share;
	}
	expect(jump).toBeLessThan(0.35);
});
