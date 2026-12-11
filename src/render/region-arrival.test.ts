import { expect, test } from "vitest";
import {
	arrivalFits,
	arrivalRiverGap,
	chooseArrival,
	firstDraw,
} from "./region-arrival";
import { seeds, start, valley } from "./region-arrival-fixture";

// The two tests that choose an arrival for every seed twice over are in
// region-arrival.scenario.test.ts: about thirty milliseconds, too much for a unit test under load.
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
