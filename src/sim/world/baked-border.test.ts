import { expect, test } from "vitest";
import { apronReach, borderPoint, touchesApron } from "./baked-border";
import { bakedBorderData } from "./baked-border-data";
import { riverExits } from "./polylines";

const tile = 1024;
/** The baked square of Thistlewake, in metres on both axes. */
const bakedSquare = { min: -2048, max: 4096 };

test("a point east of the baked square is measured from its east edge", () => {
	const point = borderPoint(bakedSquare.max + 100, 500);
	expect(point.x).toBe(bakedSquare.max);
	expect(point.y).toBe(500);
	expect(point.distanceSquared).toBe(100 * 100);
	expect(point.height).toBeGreaterThan(-160);
	expect(point.height).toBeLessThan(400);
});

test("a point beyond a corner is measured from the corner", () => {
	const point = borderPoint(bakedSquare.max + 30, bakedSquare.max + 40);
	expect(point.x).toBe(bakedSquare.max);
	expect(point.y).toBe(bakedSquare.max);
	expect(point.distanceSquared).toBe(30 * 30 + 40 * 40);
});

test("the two sides that meet at a corner give it the same baked height", () => {
	const corners = [
		[bakedSquare.min, bakedSquare.min],
		[bakedSquare.max, bakedSquare.min],
		[bakedSquare.min, bakedSquare.max],
		[bakedSquare.max, bakedSquare.max],
	] as const;
	for (const [x, y] of corners) {
		const alongX = borderPoint(x + (x === bakedSquare.max ? 2 : -2), y);
		const alongY = borderPoint(x, y + (y === bakedSquare.max ? 2 : -2));
		expect(alongX.height).toBe(alongY.height);
	}
});

test("a sample inside the square counts as on its nearest side", () => {
	const point = borderPoint(bakedSquare.max - 2, 600);
	expect(point.distanceSquared).toBe(0);
	expect(point.x).toBe(bakedSquare.max);
});

test("only tiles next to the baked square need the blend", () => {
	const first = bakedSquare.min / tile;
	const last = bakedSquare.max / tile;
	expect(touchesApron(last * tile, 1 * tile, tile)).toBe(true);
	expect(touchesApron(last * tile, last * tile, tile)).toBe(true);
	expect(touchesApron((first - 1) * tile, (first - 1) * tile, tile)).toBe(true);
	expect(touchesApron((last + 1) * tile, 1 * tile, tile)).toBe(false);
	expect(touchesApron(0, 0, tile)).toBe(false);
	expect(touchesApron(14 * tile, -9 * tile, tile)).toBe(false);
});

test("the apron is narrower than a tile, so no tile two away from the square needs it", () => {
	expect(apronReach).toBeLessThan(tile);
});

test("the border carries the baked ground blend: weights are bytes and a river crossing is pebbles", () => {
	const point = borderPoint(bakedSquare.min, 0);
	expect(point.earth).toBeGreaterThanOrEqual(0);
	expect(point.earth + point.pebbles).toBeLessThanOrEqual(255);
	// The baked river leaves the square at the south border, on the pebbles of its own bed.
	const [south, north] = riverExits;
	expect(borderPoint(south.x, south.y - 1).pebbles).toBeGreaterThan(100);
	expect(borderPoint(north.x, north.y + 1).pebbles).toBeGreaterThan(100);
});

test("the fixed river exits are where the baked river crosses the border", () => {
	// The generated river outside the square and the baked one inside meet on these points (M-2033).
	expect(riverExits).toEqual(bakedBorderData.riverExits);
});

test("the river exits point away from the square", () => {
	const [south, north] = riverExits;
	expect(south.y).toBe(bakedSquare.min);
	expect(north.y).toBe(bakedSquare.max);
	expect(south.dy).toBeLessThan(0);
	expect(north.dy).toBeGreaterThan(0);
	expect(south.dx ** 2 + south.dy ** 2).toBeCloseTo(1, 3);
	expect(north.dx ** 2 + north.dy ** 2).toBeCloseTo(1, 3);
});
