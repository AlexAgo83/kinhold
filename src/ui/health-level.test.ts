import { expect, test } from "vitest";
import { healthLevel } from "./health-level";

test("every health bar steps through the same scale", () => {
	expect([100, 80, 79, 40, 39, 0].map(healthLevel)).toEqual([
		"healthy",
		"healthy",
		"hurt",
		"hurt",
		"critical",
		"critical",
	]);
});
