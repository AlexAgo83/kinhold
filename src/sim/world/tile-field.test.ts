import { expect, test } from "vitest";
import { generateTile, tileGrid } from "./tile-field";

// Every test that generates a tile lives in tile-field.scenario.test.ts: one tile costs about 90 ms,
// which is over the 100 ms budget of a unit test on a slower machine.

test("a tile has the size of a baked tile at 2 m spacing", () => {
	expect(tileGrid).toBe(513);
});

test("an unsupported spacing is refused", () => {
	expect(() => generateTile(7, 0, 0, 32)).toThrow();
	expect(() => generateTile(7, 0, 0, 3)).toThrow();
});
