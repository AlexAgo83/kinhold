import { expect, test } from "vitest";
import {
	gaugeState,
	level,
	orderForShortcut,
	stateGlyphs,
	strongest,
} from "./component-state";

test("maps mind states to distinct shapes", () => {
	expect(stateGlyphs).toEqual({
		steady: "round",
		calm: "round",
		shaken: "triangle",
		breaking: "diamond",
	});
});

test("clamps gauge values and applies danger below the threshold", () => {
	expect([level(-1, 100), level(110, 100), level(NaN, 100)]).toEqual([
		0, 100, 0,
	]);
	expect(gaugeState(29, 30, false)).toBe("low");
	expect(gaugeState(30, 30, false)).toBe("normal");
	expect(gaugeState(0, undefined, false)).toBe("normal");
	expect(gaugeState(29, 30, true)).toBe("spill");
});

test("maps each function key to exactly one order", () => {
	expect(["F1", "F2", "F3", "F4", "F5"].map(orderForShortcut)).toEqual([
		"move",
		"attack",
		"guard",
		"work",
		"retreat",
	]);
	expect(["F0", "F6", "1", "F01", "Ctrl+1"].map(orderForShortcut)).toEqual(
		Array(5).fill(undefined),
	);
});

test("selects three strongest bonds or memories without mutating the input", () => {
	const input = [2, 1, 5, 3].map((strength) => ({ strength }));
	expect(strongest(input).map(({ strength }) => strength)).toEqual([5, 3, 2]);
	expect(input.map(({ strength }) => strength)).toEqual([2, 1, 5, 3]);
});
