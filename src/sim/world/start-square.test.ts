import { expect, test } from "vitest";
import {
	startSquareDistance,
	startSquareMax,
	startSquareMin,
} from "./start-square";

test("the start square measures metres from its sides, and nothing inside it", () => {
	expect(startSquareDistance(1030, 1030)).toBe(0);
	expect(startSquareDistance(startSquareMin, startSquareMax)).toBe(0);
	expect(startSquareDistance(startSquareMax + 300, 0)).toBe(300);
	expect(startSquareDistance(startSquareMin - 30, startSquareMin - 40)).toBe(
		50,
	);
});
