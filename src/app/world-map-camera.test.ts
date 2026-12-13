import { describe, expect, it } from "vitest";
import {
	cameraCone,
	cameraOnMap,
	coneMetres,
	farthestReach,
	groundReach,
	halfAngleOf,
	longestCone,
	type MapCamera,
	nearestReach,
	shortestCone,
	watchCamera,
} from "./world-map-camera";
import { toScreen } from "./world-map-view";

const at = (yaw: number, halfAngle = 0.5, reach = 600): MapCamera => ({
	x: 100,
	y: 200,
	yaw,
	halfAngle,
	reach,
});

describe("the camera cone on the map", () => {
	it("opens up, right, down and left for north, east, south and west (M-2231)", () => {
		const viewport = { width: 200, height: 400 };
		const view = { x: 100, y: 200, metresPerPixel: 16 };
		const screenCone = (yaw: number) => {
			const [apex, left, right] = cameraCone(at(yaw), 100);
			return [
				toScreen(view, viewport, apex.x, apex.y),
				toScreen(view, viewport, left.x, left.y),
				toScreen(view, viewport, right.x, right.y),
			] as const;
		};
		const [apex, left, right] = screenCone(0);
		expect(apex).toEqual({ x: 100, y: 200 });
		// Looking north, the camera's left edge is its western one, on the left of the map.
		expect(left.y).toBeLessThan(200);
		expect(right.y).toBeLessThan(200);
		expect(right.x).toBeGreaterThan(left.x);
		expect(cameraCone(at(0), 100)[1].x).toBeLessThan(100);
		// Looking east, the cone opens right and its left edge is the northern one, higher on the map.
		const east = screenCone(Math.PI / 2);
		expect(east[1].x).toBeGreaterThan(100);
		expect(east[2].x).toBeGreaterThan(100);
		expect(east[1].y).toBeLessThan(east[2].y);
		const south = screenCone(Math.PI);
		expect(south[1].y).toBeGreaterThan(200);
		expect(south[2].y).toBeGreaterThan(200);
		expect(south[1].x).toBeGreaterThan(south[2].x);
		const west = screenCone(-Math.PI / 2);
		expect(west[1].x).toBeLessThan(100);
		expect(west[2].x).toBeLessThan(100);
		expect(west[1].y).toBeGreaterThan(west[2].y);
	});

	it("reaches as far as asked along both edges", () => {
		const [apex, left, right] = cameraCone(at(1.1), 250);
		for (const edge of [left, right])
			expect(Math.hypot(edge.x - apex.x, edge.y - apex.y)).toBeCloseTo(250, 6);
	});

	it("stands for the ground the camera sees: zooming in grows it on the map, a higher camera lengthens it", () => {
		const pixels = (camera: MapCamera, metresPerPixel: number) =>
			coneMetres(camera, metresPerPixel) / metresPerPixel;
		// The same ground at twice the zoom is twice as many pixels.
		expect(pixels(at(0), 4)).toBeCloseTo(pixels(at(0), 8) * 2, 9);
		expect(coneMetres(at(0), 4)).toBeCloseTo(600, 9);
		const low = groundReach(10, 18, 0.93);
		const high = groundReach(20, 36, 0.93);
		expect(high).toBeCloseTo(low * 2, 6);
		expect(high).toBeGreaterThan(low);
	});

	it("keeps the ground and the cone between their bounds", () => {
		// A view whose top reaches the horizon sees the far plain; one looking almost straight down a few steps.
		expect(groundReach(2, 40, 0.93)).toBe(farthestReach);
		expect(groundReach(5, 0.5, 0.93)).toBe(nearestReach);
		// The widest zoom keeps a readable cone, the closest one never fills the map.
		expect(coneMetres(at(0, 0.5, 30), 50) / 50).toBe(shortestCone);
		expect(coneMetres(at(0, 0.5, 2000), 1) / 1).toBe(longestCone);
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
			cameraOnMap(
				{ position: [10, 50, 30], forward, target: [10, 0, 80] },
				0.93,
				16 / 9,
			);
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
