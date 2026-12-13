import { describe, expect, it } from "vitest";
import { coarseHeightAt } from "./coarse-field";
import { islandLand, seaFloor, seaLevel } from "./island";
import { riverDistanceSquared, waterways } from "./polylines";

describe("the sea level", () => {
	it("keeps the sea level between the sea floor and every inland ground, so no hollow is flooded", () => {
		expect(seaLevel).toBeGreaterThan(seaFloor);
		// A river's mouth may run under the sea level (an estuary): only the land away from the rivers is held to it.
		for (const seed of [4101, 9277, 7]) {
			const waters = waterways(seed);
			for (let x = -10240; x < 22528; x += 1024)
				for (let y = -16384; y < 16384; y += 1024)
					if (
						islandLand(seed, x, y) >= 1 &&
						riverDistanceSquared(waters, x, y) > 600 * 600
					)
						expect(coarseHeightAt(seed, x, y)).toBeGreaterThan(seaLevel + 2);
		}
	});
});
