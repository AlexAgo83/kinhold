import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { arrivalFits, chooseArrival } from "../render/region-arrival";
import { startFord } from "../sim/world/start-river";
import { startWaterAt } from "../sim/world/tile-field";
import { startArea } from "./ground-tiles";

const region = JSON.parse(
	readFileSync(
		new URL("../../assets/region/thistlewake/region.json", import.meta.url),
		"utf8",
	),
) as {
	start: { x: number; y: number };
	cells: number;
	cell: number;
	tiles: [number, number][];
};
const tileSize = region.cells * region.cell;
const regionMin = Math.min(...region.tiles.flat()) * tileSize;
const regionMax = (Math.max(...region.tiles.flat()) + 1) * tileSize;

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
