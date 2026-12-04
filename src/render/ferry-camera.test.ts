import { expect, test } from "vitest";
import { createFerryCamera } from "./ferry-camera";

const start = { x: 20, y: 25 };
const next = { x: 30, y: 35 };

test("zooms through Field and Command on the same axis and keeps a manual pan", () => {
	const camera = createFerryCamera(start, 500, false);
	camera.zoom(-10_000);
	expect(camera.update(250, start, next)).toMatchObject({
		distance: 4,
		target: start,
	});
	camera.zoom(10_000);
	expect(camera.update(250, start, start).distance).toBe(120);
	camera.pan(40, 40, 100);
	const panned = camera.update(250, start, next).target;
	expect(panned).not.toEqual(next);
	expect(camera.update(600, start, next).target).toEqual(panned);
	camera.centre(next);
	expect(camera.update(400, start, next).target).toEqual(next);
});

test("frames an idle fight and respects camera input and the automatic option", () => {
	const camera = createFerryCamera(start, 500, false);
	camera.orbit(10);
	camera.frameFight([start, next]);
	expect(camera.update(400, start, start).distance).toBe(16);
	camera.update(1_600, start, start);
	camera.frameFight([start, next]);
	expect(camera.update(400, start, start).distance).toBeGreaterThan(25);
	camera.setAutomatic(false);
	const still = camera.update(16, start, next).target;
	camera.nudge(next);
	camera.frameFight([start, { x: 120, y: 155 }]);
	expect(camera.update(3_000, next, next).target).toEqual(still);
});
