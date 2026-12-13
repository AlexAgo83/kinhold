import { expect, test } from "vitest";
import type { Field } from "./world-field";
import { contourSegments } from "./world-map-contours";

const field = (
	side: number,
	height: (x: number, y: number) => number,
): Field => {
	const metres = new Float32Array(side * side);
	for (let row = 0; row < side; row++)
		for (let column = 0; column < side; column++)
			metres[row * side + column] = height(column, row);
	return {
		seed: 1,
		stride: 1,
		side,
		cell: 100,
		metres,
		weights: new Uint8Array(side * side * 4),
	};
};

test("a ramp is cut along a straight line at its level", () => {
	const ramp = field(8, (column) => column * 10);
	const [segments] = contourSegments(ramp, [35]);
	expect(segments?.length).toBe(7 * 4);
	for (let at = 0; at < (segments?.length ?? 0); at += 4) {
		// Height 35 lies at 3.5 cells from the west edge of the plan.
		const x = (segments?.[at] as number) + 10240;
		expect(x).toBeCloseTo(350, 3);
		expect(segments?.[at + 2] as number).toBeCloseTo(
			segments?.[at] as number,
			6,
		);
	}
});

test("a bowl gives a closed loop: every cut point is shared by two segments", () => {
	const bowl = field(
		16,
		(column, row) => (column - 7.5) ** 2 + (row - 7.5) ** 2,
	);
	const segments = contourSegments(bowl, [20])[0] ?? new Float64Array();
	const ends = new Map<string, number>();
	for (let at = 0; at < segments.length; at += 2) {
		const key = `${(segments[at] as number).toFixed(3)},${(segments[at + 1] as number).toFixed(3)}`;
		ends.set(key, (ends.get(key) ?? 0) + 1);
	}
	expect(ends.size).toBeGreaterThan(8);
	for (const count of ends.values()) expect(count).toBe(2);
});
