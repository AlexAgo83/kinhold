// The maths of the map panel: which part of the Broad the picture area shows, and how a drag, a wheel turn or a button
// changes it. Pure numbers; the panel and the drawing live in world-map-session.

import { planMaxX, planMinX, planMinY } from "../sim/world/world-plan";
import { planExtent } from "./world-field";

/** The part of the Broad on show: the plan point at the middle of the picture area and the metres one pixel covers. */
export type MapView = { x: number; y: number; metresPerPixel: number };
/** The picture area, in pixels. */
export type Viewport = { width: number; height: number };

/**
 * The deepest zoom. The picture has a pixel to 32 m, so at 16 m a pixel it is magnified twice, the most that still looks
 * like a map and not like a blur.
 */
export const closestMetresPerPixel = 16;
/** One step of the zoom buttons and of a turn of the wheel. */
export const zoomStep = 1.4;

const planMaxY = planMinY + planExtent;
const centreX = planMinX + planExtent / 2;
const centreY = planMinY + planExtent / 2;

/** The farthest zoom: the whole Broad fits the shorter side of the picture area. */
const farthest = ({ width, height }: Viewport) =>
	planExtent / Math.max(1, Math.min(width, height));

/** Where the Broad's own centre is: the map opens on the whole plan. */
export function fitView(viewport: Viewport): MapView {
	return { x: centreX, y: centreY, metresPerPixel: farthest(viewport) };
}

function clampAxis(at: number, half: number, min: number, max: number) {
	// A picture area wider than the plan at this zoom keeps the plan in the middle.
	if (half * 2 >= max - min) return (min + max) / 2;
	return Math.max(min + half, Math.min(max - half, at));
}

/** Keeps the zoom between the whole Broad and the deepest zoom, and the picture area over the plan. Changes `view`. */
export function clampView(view: MapView, viewport: Viewport): MapView {
	view.metresPerPixel = Math.max(
		closestMetresPerPixel,
		Math.min(farthest(viewport), view.metresPerPixel),
	);
	view.x = clampAxis(
		view.x,
		(viewport.width * view.metresPerPixel) / 2,
		planMinX,
		planMaxX,
	);
	view.y = clampAxis(
		view.y,
		(viewport.height * view.metresPerPixel) / 2,
		planMinY,
		planMaxY,
	);
	return view;
}

/** A drag of `dx`, `dy` pixels moves the ground with the pointer. */
export function panBy(
	view: MapView,
	dx: number,
	dy: number,
	viewport: Viewport,
) {
	view.x -= dx * view.metresPerPixel;
	view.y += dy * view.metresPerPixel;
	return clampView(view, viewport);
}

/** Zooms by `factor` (above 1 closer in) and keeps the ground under the pixel `at` where it is. */
export function zoomAt(
	view: MapView,
	factor: number,
	at: { x: number; y: number },
	viewport: Viewport,
) {
	const before = toPlan(view, viewport, at.x, at.y);
	view.metresPerPixel /= factor;
	clampView(view, viewport);
	const after = toPlan(view, viewport, at.x, at.y);
	view.x += before.x - after.x;
	view.y += before.y - after.y;
	return clampView(view, viewport);
}

/** The pixel of the picture area a plan point falls on, with east to the right and north up (M-2231). */
export function toScreen(
	view: MapView,
	viewport: Viewport,
	x: number,
	y: number,
) {
	return {
		x: viewport.width / 2 + (x - view.x) / view.metresPerPixel,
		y: viewport.height / 2 - (y - view.y) / view.metresPerPixel,
	};
}

/** The plan point under a pixel of the picture area. */
export function toPlan(
	view: MapView,
	viewport: Viewport,
	px: number,
	py: number,
) {
	return {
		x: view.x + (px - viewport.width / 2) * view.metresPerPixel,
		y: view.y - (py - viewport.height / 2) * view.metresPerPixel,
	};
}

const scaleLengths = [100, 200, 500, 1000, 2000, 5000, 10000];

/** The scale bar: the longest round length that fits in 150 pixels, and how many pixels it is. */
export function scaleBar(metresPerPixel: number) {
	let metres = scaleLengths[0] ?? 100;
	for (const length of scaleLengths)
		if (length / metresPerPixel <= 150) metres = length;
	return { metres, pixels: metres / metresPerPixel };
}

/** A distance as a number and its unit: metres under a kilometre, else kilometres to one decimal. */
export function distanceParts(metres: number) {
	return metres < 1000
		? { unit: "m" as const, value: Math.round(metres / 10) * 10 }
		: { unit: "km" as const, value: Math.round(metres / 100) / 10 };
}
