import { afterEach, expect, test, vi } from "vitest";
import { defaultWorldSeed, drawWorldSeed, isWorldSeed } from "./world-seed";

afterEach(() => vi.unstubAllGlobals());

test("a world seed is a whole number the generator takes, from 0 to 2^32 - 1", () => {
	for (const seed of [0, 1, 7, 4294967295])
		expect(isWorldSeed(seed)).toBe(true);
	for (const seed of [-1, 1.5, 2 ** 32, Number.NaN, "7", null, undefined])
		expect(isWorldSeed(seed)).toBe(false);
	expect(isWorldSeed(defaultWorldSeed)).toBe(true);
});

test("a new game draws its seed from the whole range, and a test can pin it", () => {
	expect(drawWorldSeed(() => 0)).toBe(0);
	expect(drawWorldSeed(() => 0.5)).toBe(2147483648);
	expect(drawWorldSeed(() => 0.9999999999)).toBeLessThan(2 ** 32);
	vi.stubGlobal("window", { kinfallTestClock: { now: 0, worldSeed: 77 } });
	expect(drawWorldSeed(() => 0.5)).toBe(77);
	vi.stubGlobal("window", { kinfallTestClock: { now: 0, worldSeed: -3 } });
	expect(drawWorldSeed(() => 0.5)).toBe(2147483648);
});
