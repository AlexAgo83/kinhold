import { expect, test } from "vitest";
import { seededBiome } from "./world-legend";

test("the labels of the map read the seeded layout: Thistlewake at the start, Lanternfell far south", () => {
	expect(seededBiome(4101, 1030, 1030)).toBe("thistlewake");
	expect(seededBiome(4101, 2048, 13000)).toBe("lanternfell");
});
