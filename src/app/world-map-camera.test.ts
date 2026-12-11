import { describe, expect, it } from "vitest";
import {
	cameraCone,
	cameraOnMap,
	coneMetres,
	halfAngleOf,
	type MapCamera,
	watchCamera,
} from "./world-map-camera";

const at = (yaw: number, halfAngle = 0.5): MapCamera => ({
	x: 100,
	y: 200,
	yaw,
	halfAngle,
});

describe("the camera cone on the map", () => {
	it("opens north, east, south and west with the right edge on the right hand", () => {
		const [apex, left, right] = cameraCone(at(0), 100);
		expect(apex).toEqual({ x: 100, y: 200 });
		// North is up the plan: both edges lie north of the camera, the right one east of the left.
		expect(left.y).toBeGreaterThan(200);
		expect(right.y).toBeGreaterThan(200);
		expect(right.x).toBeGreaterThan(left.x);
		const east = cameraCone(at(Math.PI / 2), 100);
		expect(east[1].x).toBeGreaterThan(100);
		expect(east[2].x).toBeGreaterThan(100);
		expect(east[2].y).toBeLessThan(east[1].y);
		const south = cameraCone(at(Math.PI), 100);
		expect(south[1].y).toBeLessThan(200);
		expect(south[2].x).toBeLessThan(south[1].x);
		const west = cameraCone(at(-Math.PI / 2), 100);
		expect(west[1].x).toBeLessThan(100);
		expect(west[2].y).toBeGreaterThan(west[1].y);
	});

	it("reaches as far as asked along both edges", () => {
		const [apex, left, right] = cameraCone(at(1.1), 250);
		for (const edge of [left, right])
			expect(Math.hypot(edge.x - apex.x, edge.y - apex.y)).toBeCloseTo(250, 6);
	});

	it("keeps its size on the screen: the metres follow the zoom", () => {
		expect(coneMetres(48)).toBeCloseTo(coneMetres(24) * 2, 9);
		expect(coneMetres(24)).toBeGreaterThan(coneMetres(12));
	});

	it("widens with the field of view and the picture's shape", () => {
		expect(halfAngleOf(1.2, 16 / 9)).toBeGreaterThan(halfAngleOf(0.93, 16 / 9));
		expect(halfAngleOf(0.93, 16 / 9)).toBeGreaterThan(halfAngleOf(0.93, 1));
		const narrow = cameraCone(at(0, halfAngleOf(0.6, 1)), 100);
		const wide = cameraCone(at(0, halfAngleOf(1.4, 2)), 100);
		expect(wide[2].x - wide[1].x).toBeGreaterThan(narrow[2].x - narrow[1].x);
	});

	it("reads the camera bearing from the way it looks, and has none looking straight down", () => {
		const looking = (forward: [number, number, number]) =>
			cameraOnMap({ position: [10, 50, 30], forward }, 0.93, 16 / 9);
		expect(looking([0, -0.3, 1])?.yaw).toBeCloseTo(0, 9);
		expect(looking([1, -0.3, 0])?.yaw).toBeCloseTo(Math.PI / 2, 9);
		expect(looking([0, -0.3, -1])?.yaw).toBeCloseTo(Math.PI, 9);
		expect(looking([-1, 0, 0])?.yaw).toBeCloseTo(-Math.PI / 2, 9);
		expect(looking([0, -0.3, 1])).toMatchObject({ x: 10, y: 30 });
		expect(looking([0, -1, 0])).toBeUndefined();
	});

	it("redraws when the camera moves a metre or turns, and not when it sits still", () => {
		const moved = watchCamera();
		expect(moved(at(0.3))).toBe(true);
		expect(moved(at(0.3))).toBe(false);
		expect(moved({ ...at(0.3), x: 100.2 })).toBe(false);
		expect(moved({ ...at(0.3), x: 102 })).toBe(true);
		expect(moved({ ...at(0.8), x: 102 })).toBe(true);
		expect(moved(undefined)).toBe(true);
		expect(moved(undefined)).toBe(false);
	});
});
