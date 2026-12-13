import { expect, test } from "vitest";
import { arrivalFits, chooseArrival } from "../render/region-arrival";
import { startFord } from "../sim/world/start-river";
import { startWaterAt } from "../sim/world/tile-field";
import { startArea } from "./ground-tiles";

/** The ground round the ford the region reads, in metres (the square the start was once baked on). */
const regionMin = -2048;
const regionMax = 4096;
/** Where the region places a new game before the arrival moves it (region-terrain.ts). */
const region = { start: { x: 1030, y: 1030 } };

// The arrival a new game (and a save moved from the baked square) gets on the generated start (M-2005).
test.each([7, 11, 1234])(
	"on world seed %i the company arrives on dry, gentle ground of the generated start, away from its river",
	(seed) => {
		const area = startArea(seed);
		const terrain = {
			height: area.ground,
			river: area.river,
			water: area.water,
			inside: (x: number, y: number) =>
				Math.min(x - regionMin, y - regionMin, regionMax - x, regionMax - y) >
				30,
		};
		const arrival = chooseArrival(region.start, 1, terrain);
		expect(arrival).not.toEqual(region.start);
		expect(arrivalFits(terrain, arrival)).toBe(true);
		// The ford stays within 150 m of (1030, 1030), and the swim point is past its shallows on the river.
		const ford = startFord(seed);
		expect(Math.hypot(ford.x - 1030, ford.y - 1030)).toBeLessThan(150);
		const deep = area.deep;
		expect(Math.hypot(deep.x - ford.x, deep.y - ford.y)).toBeGreaterThan(80);
		expect(startWaterAt(seed, deep.x, deep.y).distance).toBeLessThan(1);
	},
);
