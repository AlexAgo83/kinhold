import { expect, test } from "vitest";
import { gaugeState, glyphForState, limitLevel, selectOrder } from "./state";

test("keeps each mind state mapped to its distinct glyph", () => {
	expect(glyphForState).toEqual({
		calm: "round",
		shaken: "triangle",
		breaking: "diamond",
	});
});

test("uses a strict danger threshold and retains the spill signal", () => {
	expect(gaugeState(29, 30, true)).toEqual({ low: true, spill: true });
	expect(gaugeState(30, 30, false)).toEqual({ low: false, spill: false });
	expect(gaugeState(31, 30, false)).toEqual({ low: false, spill: false });
	expect(
		[-1, 50.5, 120, Number.NaN, Number.POSITIVE_INFINITY].map(limitLevel),
	).toEqual([0, 50.5, 100, 0, 0]);
});

test("changes the active order only for an available selection", () => {
	const orders = ["move", "guard"];
	expect(selectOrder(orders, "move", "guard")).toBe("guard");
	expect(selectOrder(orders, "move", "retreat")).toBe("move");
	expect(selectOrder([], undefined, "guard")).toBeUndefined();
});
