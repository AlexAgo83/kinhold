import { beforeAll, expect, test } from "vitest";
import { measureInvariants } from "./handedness-baseline.mjs";
import baseline from "./reference/handedness-baseline.json";

let measured: Awaited<ReturnType<typeof measureInvariants>>;
beforeAll(async () => {
	measured = await measureInvariants();
});

test("handedness preserves the existing terrain checksum pins", () => {
	expect(measured.terrainPins).toEqual(baseline.unchanged.terrainPins);
});

test("handedness preserves both 60-second save replay hashes and poses", () => {
	expect(measured.saveReplay).toEqual(baseline.unchanged.saveReplay);
});

test("handedness preserves the plan wind displacement", () => {
	expect(measured.planWind).toEqual(baseline.unchanged.planWind);
});

test("handedness preserves the world vectors of the sun and moon", () => {
	expect(measured.skyWorldXYZ).toEqual(baseline.unchanged.skyWorldXYZ);
});

test("the historical field and Broad targets describe an east-right view", () => {
	const native = "overview north 80 (document probe)";
	const east = baseline.setup.projectionPoints.indexOf("east");
	const target = baseline.expectedToFlip.projectionScreenX[native][east];
	expect(target).toBeCloseTo(699.33, 2);
	expect(baseline.measured.projections[native].east[0]).toBeCloseTo(300.67, 2);
	const { left, right } =
		baseline.expectedToFlip.horizontalKeyPlanDelta["overview north"];
	expect(left).toEqual([-10.15, 0]);
	expect(right).toEqual([10.15, 0]);
	const broad = baseline.expectedToFlip.broadLandmarkPixels;
	expect(broad["furrow-market"][0]).toBeGreaterThan(
		Number(broad["thistlewake-ford"][0]),
	);
	expect(broad.lanternfell[1]).toBeLessThan(
		Number(broad["thistlewake-ford"][1]),
	);
});
