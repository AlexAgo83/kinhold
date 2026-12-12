import { describe, expect, it } from "vitest";
import {
	broad,
	clampView,
	fitScale,
	isStart,
	regionName,
	relief,
	tileIndex,
	toMetres,
	toPixels,
	wholeBroad,
	zoomAt,
} from "./world-map";

describe("the World tab's map", () => {
	it("names the planning regions of the generation note", () => {
		expect(regionName(-10000, 16000)).toBe("A1");
		expect(regionName(3000, 12000)).toBe("B1");
		expect(regionName(1030, 1030)).toBe("B2");
		expect(regionName(22000, -16000)).toBe("D4");
		expect(regionName(-10241, 0)).toBeUndefined();
		expect(regionName(0, 16384)).toBeUndefined();
	});

	it("counts the 1,024 m tiles and which of them make the start square", () => {
		expect(tileIndex(-1)).toBe(-1);
		expect(tileIndex(1030)).toBe(1);
		expect(isStart(-2, -2)).toBe(true);
		expect(isStart(3, 3)).toBe(true);
		expect(isStart(4, 0)).toBe(false);
		expect(isStart(0, -3)).toBe(false);
	});

	it("converts between metres and pixels, north up", () => {
		const view = wholeBroad();
		const centre = toPixels(view, view.x, view.y);
		expect(centre.px).toBeCloseTo(512);
		expect(centre.py).toBeCloseTo(512);
		const north = toPixels(view, view.x, broad.maxY);
		expect(north.py).toBeLessThan(centre.py);
		const back = toMetres(view, 100, 900);
		const again = toPixels(view, back.x, back.y);
		expect(again.px).toBeCloseTo(100);
		expect(again.py).toBeCloseTo(900);
	});

	it("zooms about the point under the pointer and stays within the Broad", () => {
		const view = wholeBroad();
		const before = toMetres(view, 200, 300);
		const zoomed = zoomAt(view, 200, 300, 8);
		const after = toMetres(zoomed, 200, 300);
		expect(zoomed.scale).toBeCloseTo(view.scale * 8);
		expect(after.x).toBeCloseTo(before.x, 3);
		expect(after.y).toBeCloseTo(before.y, 3);
		expect(zoomAt(view, 0, 0, 1 / 100).scale).toBeCloseTo(fitScale());
		expect(zoomAt(view, 512, 512, 1e6).scale).toBeCloseTo(1);
		const far = clampView({ x: 1e9, y: -1e9, scale: 0.5 });
		expect(far.x).toBe(broad.maxX);
		expect(far.y).toBe(broad.minY);
	});

	it("shades a height field north up and darkens it at dusk", () => {
		const count = 3;
		// Low in the south row, high in the north row.
		const heights = Uint16Array.from([0, 0, 0, 0, 0, 0, 65535, 65535, 65535]);
		const day = relief(heights, count, 500, 32, false);
		const dusk = relief(heights, count, 500, 32, true);
		const red = (pixels: Uint8ClampedArray, line: number) =>
			pixels[line * count * 4 + 4] ?? 0;
		// Image line 0 is the northernmost row, so it holds the tall ground.
		expect(red(day, 0)).toBeGreaterThan(red(day, 2));
		expect(red(dusk, 0)).toBeLessThan(red(day, 0));
		expect(day[3]).toBe(255);
		expect(day.length).toBe(count * count * 4);
	});
});
