import { describe, expect, it } from "vitest";
import { coarseHeightAt } from "./coarse-field";
import { islandLand, seaFloor, seaLevel } from "./island";

describe("the sea level", () => {
	it("keeps the sea level between the sea floor and every inland ground, so no hollow is flooded", () => {
		expect(seaLevel).toBeGreaterThan(seaFloor);
		for (const seed of [4101, 9277, 7])
			for (let x = -10240; x < 22528; x += 1024)
				for (let y = -16384; y < 16384; y += 1024)
					if (islandLand(seed, x, y) >= 1)
						expect(coarseHeightAt(seed, x, y)).toBeGreaterThan(seaLevel + 2);
	});
});
