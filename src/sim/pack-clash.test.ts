import { expect, test } from "vitest";
import { ditchdogs, stepPack } from "./pack";
import { seededRandom } from "./random";

// The twelve-second brawls of this file live in pack-clash.scenario.test.ts, beside the full minute:
// they run about forty milliseconds each, too much for a unit test on a loaded runner.
test("a group alone does not clash", () => {
	const dogs = ditchdogs({ x: 0, y: 0 });
	const events = stepPack(dogs, [], 1, 0.1, seededRandom(1), 20, []);
	expect(events.some((event) => event.type === "clash")).toBe(false);
});
