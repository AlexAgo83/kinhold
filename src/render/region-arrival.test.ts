import { expect, test } from "vitest";
import {
	type ArrivalTerrain,
	arrivalFits,
	arrivalRiverGap,
	chooseArrival,
	firstDraw,
} from "./region-arrival";

/** A valley: a river along x = 0 with its water at 0, the ground rising gently on both sides. */
const valley = (overrides: Partial<ArrivalTerrain> = {}): ArrivalTerrain => ({
	height: (x) => 0.06 * Math.abs(x),
	river: (x) => Math.abs(x),
	water: () => 0,
	inside: (x, y) => Math.abs(x) < 400 && Math.abs(y) < 400,
	...overrides,
});
// On the flow line itself, as a ford start is: neither bank is nearer.
const start = { x: 0, y: 0 };
const seeds = Array.from({ length: 16 }, (_, i) => 1 + i * 7919);

test("every seed arrives dry, above the river and on gentle ground, the whole company with it", () => {
	const terrain = valley();
	for (const seed of seeds) {
		const at = chooseArrival(start, seed, terrain);
		expect(arrivalFits(terrain, at), `seed ${seed}`).toBe(true);
		expect(terrain.river(at.x, at.y)).toBeGreaterThanOrEqual(arrivalRiverGap);
		expect(terrain.height(at.x, at.y)).toBeGreaterThan(0);
		// Near enough the start that the ford is a short walk away.
		expect(Math.hypot(at.x - start.x, at.y - start.y)).toBeLessThanOrEqual(156);
	}
});

test("a start already back from the water arrives further back still, never along the bank", () => {
	const terrain = valley();
	for (const seed of seeds) {
		const at = chooseArrival({ x: -50, y: 0 }, seed, terrain);
		expect(terrain.river(at.x, at.y)).toBeGreaterThanOrEqual(65);
	}
});

test("the company stays on the start's bank: the river is still to cross", () => {
	const terrain = valley();
	for (const seed of seeds)
		expect(chooseArrival({ x: -4, y: 0 }, seed, terrain).x).toBeLessThan(0);
});

test("one seed always chooses the same place, and from the flow line seeds choose both banks", () => {
	const terrain = valley();
	const sides = new Set<number>();
	for (const seed of seeds) {
		const at = chooseArrival(start, seed, terrain);
		expect(chooseArrival(start, seed, terrain)).toEqual(at);
		sides.add(Math.sign(at.x));
	}
	expect(sides).toEqual(new Set([-1, 1]));
});

test("a steep bank is never chosen: the company arrives on the gentle one", () => {
	// East of the river the valley side climbs at 40 %: too steep to arrive on.
	const terrain = valley({
		height: (x) => (x > 0 ? 0.4 * x : 0.06 * -x),
	});
	for (const seed of seeds) {
		const at = chooseArrival(start, seed, terrain);
		expect(at.x, `seed ${seed}`).toBeLessThan(0);
		expect(arrivalFits(terrain, at)).toBe(true);
	}
});

test("low ground by the water is never chosen, even far from the flow line", () => {
	// West of the river a flat marsh lies level with the water.
	const terrain = valley({ height: (x) => (x < 0 ? 0 : 0.06 * x) });
	for (const seed of seeds)
		expect(chooseArrival(start, seed, terrain).x).toBeGreaterThan(0);
});

test("without a place that fits, the driest gentle point is taken, else the start", () => {
	// A narrow strip: nowhere is far enough from the water.
	const strip = valley({
		inside: (x, y) => Math.abs(x) < 40 && Math.abs(y) < 400,
		river: (x) => Math.min(Math.abs(x), arrivalRiverGap - 5),
	});
	const at = chooseArrival(start, 3, strip);
	expect(strip.inside(at.x, at.y)).toBe(true);
	expect(strip.height(at.x, at.y)).toBeGreaterThanOrEqual(0);
	// Underwater everywhere: nothing to choose, the start stays.
	const flood = valley({ water: () => 100 });
	expect(chooseArrival(start, 3, flood)).toEqual(start);
});

test("the bearings turn as the simulation's seeded stream would", () => {
	// Captures name arrivals by seed: the copied draw gives what `seededRandom(seed)()` gives.
	const drawn: [number, number][] = [
		[0, 0.26642920868471265],
		[1, 0.6270739405881613],
		[2, 0.7342509443406016],
		[7920, 0.16673601930961013],
		[2 ** 32 - 1, 0.8964226141106337],
	];
	for (const [seed, value] of drawn) expect(firstDraw(seed)).toBe(value);
});
