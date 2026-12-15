import { describe, expect, it } from "vitest";
import {
	emptyDelta,
	historyVersion,
	isGone,
	isKilled,
	join,
	kill,
	readDelta,
	recruit,
	see,
} from "./delta";

describe("the delta a save keeps over the history", () => {
	it("records a killed person once and the camp joined", () => {
		let delta = emptyDelta();
		delta = kill(kill(delta, 3, 12), 3, 12);
		delta = join(delta, 3);
		expect(delta.killed).toEqual([[3, 12]]);
		expect(isKilled(delta, 3, 12)).toBe(true);
		expect(isKilled(delta, 3, 13)).toBe(false);
		expect(delta.joined).toBe(3);
	});

	it("reads what was stored, and falls back when it cannot be applied", () => {
		const stored = JSON.parse(JSON.stringify(kill(emptyDelta(), 1, 2)));
		expect(readDelta(stored)).toEqual({ delta: stored, applies: true });
		// Another history version is kept as stored but not applied.
		const older = { ...stored, version: historyVersion - 1 };
		expect(readDelta(older)).toEqual({ delta: older, applies: false });
		// Nothing readable is an empty delta, and junk entries are dropped.
		expect(readDelta(undefined)).toEqual({
			delta: emptyDelta(),
			applies: true,
		});
		expect(
			readDelta({
				version: historyVersion,
				killed: [[1, 2], "x", [3]],
				joined: "a",
			}).delta,
		).toEqual({
			version: historyVersion,
			killed: [[1, 2]],
			joined: -1,
			seen: [],
			recruited: [],
		});
	});

	it("records a seen settlement once and reads a delta saved before it existed", () => {
		const delta = see(see(emptyDelta(), 5), 5);
		expect(delta.seen).toEqual([5]);
		const older = readDelta({
			version: historyVersion,
			killed: [],
			joined: -1,
		});
		expect(older.applies).toBe(true);
		expect(older.delta.seen).toEqual([]);
		expect(readDelta({ ...delta, seen: [5, "x", 2.5] }).delta.seen).toEqual([
			5,
		]);
	});

	it("records a recruit once, counts it as gone, and reads an older save without any", () => {
		const delta = recruit(recruit(emptyDelta(), 3, 7), 3, 7);
		expect(delta.recruited).toEqual([[3, 7]]);
		expect(isGone(delta, 3, 7)).toBe(true);
		expect(isKilled(delta, 3, 7)).toBe(false);
		expect(isGone(delta, 3, 8)).toBe(false);
		expect(
			readDelta({ version: historyVersion, killed: [], joined: -1 }).delta
				.recruited,
		).toEqual([]);
		expect(
			readDelta({ ...delta, recruited: [[3, 7], "x"] }).delta.recruited,
		).toEqual([[3, 7]]);
	});
});
