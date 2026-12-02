import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { createFixedTimestep } from "./fixed-timestep";
import { createSeededRandom } from "./seeded-random";

function replay(seed: number, elapsed: readonly number[]) {
	const random = createSeededRandom(seed);
	const state = { tick: 0, draws: [] as number[] };
	const advance = createFixedTimestep(10_000, (tick) => {
		state.tick = tick;
		state.draws.push(random());
	});
	for (const interval of elapsed) advance(interval);
	const hash = createHash("sha256").update(JSON.stringify(state)).digest("hex");
	return { tick: state.tick, hash };
}

test("replays the same seed to the same state hash across frame schedules", () => {
	const first = replay(42, [5_000, 12_000, 23_000]);
	expect(first.tick).toBe(4);
	expect(replay(42, [40_000])).toEqual(first);
	expect(replay(43, [40_000]).hash).not.toBe(first.hash);
});

test("rejects fractional, negative and unsafe times", () => {
	expect(() => createFixedTimestep(0, () => {})).toThrow(RangeError);
	const advance = createFixedTimestep(10_000, () => {});
	for (const invalid of [-1, 0.1, Infinity]) {
		expect(() => advance(invalid)).toThrow(RangeError);
	}
	advance(9_000);
	expect(() => advance(Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
});
