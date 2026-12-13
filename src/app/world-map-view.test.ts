import { describe, expect, it } from "vitest";
import { planMaxX, planMinX } from "../sim/world/world-plan";
import { planExtent } from "./world-field";
import {
	clampView,
	closestMetresPerPixel,
	distanceParts,
	fitView,
	panBy,
	scaleBar,
	toPlan,
	toScreen,
	zoomAt,
} from "./world-map-view";

const viewport = { width: 880, height: 620 };

describe("the map view", () => {
	it("opens on the whole Broad, centred, fitting the shorter side", () => {
		const view = fitView(viewport);
		expect(view.x).toBe((planMinX + planMaxX) / 2);
		expect(view.metresPerPixel).toBeCloseTo(planExtent / 620, 6);
	});

	it("maps plan points to pixels and back with east to the right (M-2231)", () => {
		const view = { x: 5000, y: -3000, metresPerPixel: 40 };
		const west = toScreen(view, viewport, 4000, -2000);
		const at = toScreen(view, viewport, 6000, -2000);
		expect(at.x).toBeGreaterThan(west.x);
		expect(at.x).toBeCloseTo(440 + 25, 6);
		expect(at.y).toBeCloseTo(310 - 25, 6);
		const back = toPlan(view, viewport, at.x, at.y);
		expect(back.x).toBeCloseTo(6000, 6);
		expect(back.y).toBeCloseTo(-2000, 6);
		expect(toPlan(view, viewport, west.x, west.y)).toEqual({
			x: 4000,
			y: -2000,
		});
	});

	it("zooms about the pointer and keeps the ground under it", () => {
		const view = { x: 6000, y: 0, metresPerPixel: 30 };
		const at = { x: 300, y: 200 };
		const before = toPlan(view, viewport, at.x, at.y);
		zoomAt(view, 1.5, at, viewport);
		const after = toPlan(view, viewport, at.x, at.y);
		expect(view.metresPerPixel).toBeCloseTo(20, 6);
		expect(after.x).toBeCloseTo(before.x, 6);
		expect(after.y).toBeCloseTo(before.y, 6);
	});

	it("stops at the deepest zoom and at the whole Broad", () => {
		const view = fitView(viewport);
		for (let i = 0; i < 40; i++)
			zoomAt(view, 1.4, { x: 440, y: 310 }, viewport);
		expect(view.metresPerPixel).toBe(closestMetresPerPixel);
		for (let i = 0; i < 40; i++)
			zoomAt(view, 1 / 1.4, { x: 0, y: 0 }, viewport);
		expect(view.metresPerPixel).toBeCloseTo(
			fitView(viewport).metresPerPixel,
			6,
		);
	});

	it("moves the ground with the drag and keeps the plan under the picture area", () => {
		const view = { x: 6000, y: 0, metresPerPixel: 20 };
		const before = toScreen(view, viewport, 6000, 0);
		panBy(view, 10, -5, viewport);
		expect(view.x).toBeCloseTo(6000 - 200, 6);
		expect(view.y).toBeCloseTo(0 - 100, 6);
		expect(toScreen(view, viewport, 6000, 0)).toEqual({
			x: before.x + 10,
			y: before.y - 5,
		});
		panBy(view, -1e9, 1e9, viewport);
		const right = toScreen(view, viewport, planMaxX, 0).x;
		expect(right).toBeCloseTo(viewport.width, 6);
		panBy(view, 1e9, 0, viewport);
		const left = toScreen(view, viewport, planMinX, 0).x;
		expect(left).toBeCloseTo(0, 6);
		const top = clampView({ x: 0, y: 1e9, metresPerPixel: 40 }, viewport);
		expect(top.y).toBeLessThan(1e9);
	});

	it("picks a round scale bar of at most 150 pixels", () => {
		for (const mpp of [16, 40, 90, 400, 1000]) {
			const bar = scaleBar(mpp);
			expect(bar.pixels).toBeLessThanOrEqual(150);
			expect(bar.pixels).toBeGreaterThan(0);
		}
		expect(scaleBar(40).metres).toBe(5000);
	});

	it("tells a distance in metres under a kilometre and kilometres above", () => {
		expect(distanceParts(172)).toEqual({ unit: "m", value: 170 });
		expect(distanceParts(4812)).toEqual({ unit: "km", value: 4.8 });
	});
});
