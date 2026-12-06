import { expect, test } from "vitest";
import { nightShare } from "./ambience";

test("night eases in over dusk and out over dawn", () => {
	expect([12, 19, 20, 21, 2, 5, 6, 7].map(nightShare)).toEqual([
		0, 0, 0.5, 1, 1, 1, 0.5, 0,
	]);
});
