import { expect, test } from "vitest";
import { seatHeight } from "./ford-flora";

test("a plant on a slope sits on the lowest ground under its base", () => {
	const slope = (x: number) => 0.5 * x;
	expect(seatHeight(slope, 10, 0, 1)).toBe(4.5);
	expect(seatHeight(() => 3, 10, 0, 1)).toBe(3);
});
