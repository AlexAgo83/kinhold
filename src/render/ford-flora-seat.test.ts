import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { expect, test } from "vitest";
import { baseFootprint, footprintOf, seatPlant } from "./ford-flora-seat";

// A set of grass clumps laid out 3 m either side of its origin, like grass_medium_01.
const strip = footprintOf([-3, 0, -0.2, 3, 0, 0.2, 0, 0.4, 0, -3, 0.4, 1]);
const upright = Quaternion.Identity();

/** Height of each base corner above the ground once seated: positive floats, negative is buried. */
function gaps(
	height: (x: number, z: number) => number,
	seat: ReturnType<typeof seatPlant>,
	size: number,
) {
	return strip.map((point) => {
		const at = new Vector3(point.x, point.y, point.z)
			.scaleInPlace(size)
			.applyRotationQuaternionInPlace(seat.rotation);
		return seat.y + at.y - height(10 + at.x, at.z);
	});
}

test("the base footprint is read from the geometry near the ground", () => {
	const xs = strip.map((point) => point.x);
	expect(Math.min(...xs)).toBe(-3);
	expect(Math.max(...xs)).toBe(3);
	// The raised leaf at z = 1 above the ground band does not widen the base.
	expect(Math.max(...strip.map((point) => point.z))).toBe(0.2);
});

test("a wide set on a slope lies along it with no corner floating", () => {
	const slope = (x: number) => 0.5 * x;
	const seat = seatPlant(slope, 10, 0, strip, 1, upright, true);
	for (const gap of gaps(slope, seat, 1)) expect(gap).toBeCloseTo(0, 6);
	// The plant's up axis is the slope's normal.
	const up = new Vector3(0, 1, 0).applyRotationQuaternionInPlace(seat.rotation);
	expect(up.x).toBeCloseTo(-0.5 / Math.hypot(0.5, 1), 6);
});

test("on curved ground and for upright trees no corner floats", () => {
	const hill = (x: number, z: number) => 8 - 0.05 * ((x - 10) ** 2 + z * z);
	for (const follow of [true, false]) {
		const seat = seatPlant(hill, 10, 0, strip, 1.5, upright, follow);
		for (const gap of gaps(hill, seat, 1.5))
			expect(gap).toBeLessThanOrEqual(1e-9);
	}
	const tree = seatPlant((x) => 0.5 * x, 10, 0, strip, 1, upright, false);
	expect(tree.rotation.equals(upright)).toBe(true);
	expect(tree.y).toBe(3.5);
});

test("the footprint reads models as large as a tree", () => {
	// 80 000 vertices: spreading them as push() arguments (the stack holds about 120 000) overflowed the call
	// stack and hid every plant. Kept just above that line so a busy machine still reads it within budget.
	const positions = new Float32Array(240_000);
	positions.set([-2, 0, 0, 2, 0, 0, 0, 5, 0]);
	const base = baseFootprint([
		{ getVerticesData: () => positions },
		{ getVerticesData: () => null },
	] as unknown as Parameters<typeof baseFootprint>[0]);
	expect(Math.min(...base.map((point) => point.x))).toBe(-2);
	expect(Math.max(...base.map((point) => point.x))).toBe(2);
});
