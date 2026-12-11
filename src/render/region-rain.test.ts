import { expect, test } from "vitest";
import { rainCap, rainLook, rainReach } from "./region-rain";

test("the layer thins with quality and is absent with reduced motion", () => {
	expect(rainCap("high", false)).toBeGreaterThan(rainCap("medium", false));
	expect(rainCap("medium", false)).toBeGreaterThan(rainCap("low", false));
	expect(rainCap("low", false)).toBeGreaterThan(0);
	expect(rainCap("high", true)).toBe(0);
});

test("dry weather changes nothing and steady rain dims, fogs and greys", () => {
	expect(rainLook(0)).toEqual({ light: 1, sky: 1, fog: 0, grey: 0 });
	const wet = rainLook(1);
	expect(wet.light).toBeLessThan(1);
	expect(wet.sky).toBeLessThan(1);
	expect(wet.fog).toBeGreaterThan(0);
	expect(wet.grey).toBeGreaterThan(0);
});

test("the layer widens with the camera distance and keeps its near size close up", () => {
	expect(rainReach(0).half).toBe(10);
	expect(rainReach(12).half).toBe(10);
	expect(rainReach(46).half).toBeGreaterThan(rainReach(12).half);
	expect(rainReach(120).half).toBeGreaterThan(rainReach(46).half);
	expect(rainReach(5000).half).toBe(90);
	expect(rainReach(120).streak).toBeGreaterThan(rainReach(12).streak);
});
