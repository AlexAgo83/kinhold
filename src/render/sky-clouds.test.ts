import { expect, test } from "vitest";
import {
	cloudCover,
	domeRings,
	domeSegments,
	domeVertices,
} from "./sky-clouds";

test("the clouds are the same on every call, and clear below and at the horizon", () => {
	expect(cloudCover(1.2, 0.6)).toBe(cloudCover(1.2, 0.6));
	for (let azimuth = 0; azimuth < 6.3; azimuth += 0.3) {
		expect(cloudCover(azimuth, 0)).toBe(0);
		expect(cloudCover(azimuth, -0.2)).toBe(0);
	}
});

test("the sky is part cloudy: some banks, some clear sky, never fully opaque", () => {
	const { covers } = domeVertices();
	expect(covers).toHaveLength((domeRings + 1) * (domeSegments + 1));
	for (const cover of covers) {
		expect(cover).toBeGreaterThanOrEqual(0);
		expect(cover).toBeLessThanOrEqual(0.85);
	}
	const cloudy = covers.filter((cover) => cover > 0.2).length / covers.length;
	expect(cloudy).toBeGreaterThan(0.1);
	expect(cloudy).toBeLessThan(0.7);
});

test("the dome's vertices lie on the unit upper hemisphere", () => {
	const { positions, indices } = domeVertices();
	for (let index = 0; index < positions.length; index += 3) {
		const [x, y, z] = positions.slice(index, index + 3) as [
			number,
			number,
			number,
		];
		expect(Math.hypot(x, y, z)).toBeCloseTo(1, 9);
		expect(y).toBeGreaterThanOrEqual(0);
	}
	expect(indices).toHaveLength(domeRings * domeSegments * 6);
});
