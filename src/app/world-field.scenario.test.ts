import { expect, test } from "vitest";
import { biomeWeightsAt, coarseHeightAt } from "../sim/world/coarse-field";
import { planMinX, planMinY } from "../sim/world/world-plan";
import {
	computeField,
	type Field,
	heightPixels,
	pinnedHeights,
	pinnedMetresAt,
	type Slicing,
} from "./world-field";

const instant = (stop = () => false, budget = 1e9): Slicing => {
	let clock = 0;
	return {
		stop,
		progress: () => {},
		now: () => clock++,
		pause: async () => {},
		budget,
	};
};
// 33 x 33 samples, 1,024 m apart: the whole Broad at a test-sized cost.
const stride = 32;

test("the World tab's generated field computes the same values as the simulation functions, whatever the slicing", async () => {
	const whole = await computeField(3, stride, instant());
	const sliced = await computeField(
		3,
		stride,
		instant(() => false, 5),
	);
	expect(whole?.side).toBe(33);
	expect(whole?.cell).toBe(1024);
	expect(sliced?.metres).toEqual(whole?.metres);
	expect(sliced?.weights).toEqual(whole?.weights);
	const x = planMinX + 7 * 1024;
	const y = planMinY + 12 * 1024;
	expect(whole?.metres[12 * 33 + 7]).toBeCloseTo(
		coarseHeightAt(3, x, y, biomeWeightsAt(3, x, y)),
		3,
	);
	const other = await computeField(4, stride, instant());
	expect(other?.metres).not.toEqual(whole?.metres);
});

test("the generated field reads the pinned height at a point and encodes a whole field", async () => {
	const field = (await computeField(2, stride, instant())) as Field;
	const x = planMinX + 3 * 1024;
	const y = planMinY + 5 * 1024;
	expect(pinnedMetresAt(field, x, y, undefined)).toBe(field.metres[5 * 33 + 3]);
	expect(pinnedMetresAt(field, planMinX - 5000, y, undefined)).toBeUndefined();
	expect(pinnedHeights(field, undefined)).toHaveLength(33 * 33);
	const day = heightPixels(field, undefined, false);
	const dusk = heightPixels(field, undefined, true);
	expect(day).toHaveLength(33 * 33 * 4);
	expect(dusk).not.toEqual(day);
});
