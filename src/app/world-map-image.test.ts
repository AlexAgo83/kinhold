import { beforeAll, describe, expect, it } from "vitest";
import { biomeOf } from "../sim/world/biome-layout";
import { biomeWeightsAt, coarseHeightAt } from "../sim/world/coarse-field";
import { followBiome } from "../sim/world/follow-biome";
import { waterways } from "../sim/world/polylines";
import { placesOf } from "../sim/world/seed-places";
import { biomeIds, planMinX, planMinY } from "../sim/world/world-plan";
import { createExplored, markExplored } from "../sim/world-explored";
import { createPlaceStates, visitPlaces } from "../sim/world-places";
import en from "../ui/catalogs/en.json";
import type { Field } from "./world-field";
import {
	composeFog,
	mapSide,
	paintTerrain,
	parchment,
	toMapPixel,
} from "./world-map-image";
import { fogSide, paintFog } from "./world-map-image-fog";
import {
	drawMapLabels,
	type LabelContext,
	mapLabels,
} from "./world-map-image-labels";
import { biomeBox } from "./world-map-label-fit";

/** A coarse field of one cell per two generation tiles (2,048 m): the real functions, under three hundred samples. */
function smallField(seed: number): Field {
	const cell = 2048;
	const side = 32768 / cell + 1;
	const metres = new Float32Array(side * side);
	const weights = new Uint8Array(side * side * 4);
	for (let row = 0; row < side; row++)
		for (let column = 0; column < side; column++) {
			const x = planMinX + column * cell;
			const y = planMinY + row * cell;
			const blend = biomeWeightsAt(seed, x, y);
			const index = row * side + column;
			metres[index] = coarseHeightAt(seed, x, y, blend);
			for (let k = 0; k < biomeIds.length; k++)
				weights[index * 4 + k] = Math.round((blend[k] as number) * 255);
		}
	return { seed, stride: 32, side, cell, metres, weights };
}

const pixelAt = (
	pixels: Uint8ClampedArray,
	side: number,
	x: number,
	y: number,
) => {
	const { px, py } = toMapPixel(x, y, side);
	const offset = (Math.floor(py) * side + Math.floor(px)) * 4;
	return [
		pixels[offset] ?? 0,
		pixels[offset + 1] ?? 0,
		pixels[offset + 2] ?? 0,
	];
};

// Built once, outside the timed tests.
const field = smallField(11);
const other = smallField(4000000000);

describe("the terrain of the world map", () => {
	const side = 256;
	const terrain = paintTerrain(field, 11, side);
	// The other seed's rivers are routed once here, not inside the timed test (the start square too since M-2191).
	waterways(4000000000);
	// Painted here too: the first painting of another seed builds its whole coarse ground, past a unit test's budget.
	const otherSmall = paintTerrain(other, 4000000000, 64);
	// Both paintings of the seed are made here, outside the timed test: two paintings plus the comparisons ran past the budget on a slower runner.
	const small = paintTerrain(field, 11, 64);
	const smallAgain = paintTerrain(field, 11, 64);

	it("is opaque, deterministic and different for another seed", () => {
		expect(
			small.every((value, index) => index % 4 !== 3 || value === 255),
		).toBe(true);
		expect(smallAgain).toEqual(small);
		expect(otherSmall).not.toEqual(small);
	});

	it("paints each biome in its own hue", () => {
		// The points are Thistlewake, Lanternfell and Ochre Steps ground of seed 11, on land: the last two are plan
		// points where the seed's own layout of the biomes puts them (M-2245).
		const [red = 0, green = 0] = pixelAt(terrain, side, 3000, -2200);
		expect(green).toBeGreaterThan(red);
		const [coldRed = 0, , coldBlue = 0] = pixelAt(
			terrain,
			side,
			...followBiome(11, -3000, 13000),
		);
		expect(coldBlue).toBeGreaterThan(coldRed - 10);
		const [ochreRed = 0, , ochreBlue = 0] = pixelAt(
			terrain,
			side,
			...followBiome(11, 6000, -11000),
		);
		expect(ochreRed).toBeGreaterThan(ochreBlue + 40);
	});

	it("draws the rivers of the seed over the ground", () => {
		const [ax, ay, bx, by] = waterways(11).rivers.segments;
		const middle = pixelAt(
			terrain,
			side,
			((ax ?? 0) + (bx ?? 0)) / 2,
			((ay ?? 0) + (by ?? 0)) / 2,
		);
		expect((middle[2] ?? 0) - (middle[0] ?? 0)).toBeGreaterThan(40);
	});
});

// The fog fixtures, built once outside the timed tests: a blank mask and a mask with one walked tile.
const walkedTile = createExplored();
markExplored(walkedTile, 2560, -2560, 0);
const blankFog = new Float32Array(fogSide * fogSide);
paintFog(createExplored(), blankFog);
const walkedFog = new Float32Array(fogSide * fogSide);
paintFog(walkedTile, walkedFog);
const fogSideInPixels = 128;
const groundPixels = paintTerrain(field, 11, fogSideInPixels);
const blankPicture = new Uint8ClampedArray(fogSideInPixels ** 2 * 4);
composeFog(groundPixels, blankFog, fogSideInPixels, blankPicture);
const walkedPicture = new Uint8ClampedArray(fogSideInPixels ** 2 * 4);
composeFog(groundPixels, walkedFog, fogSideInPixels, walkedPicture);

describe("the fog of exploration", () => {
	it("hides what was not walked and shows what was, with a soft edge between", () => {
		const { px, py } = toMapPixel(2560, -2560, fogSide);
		expect(
			walkedFog[Math.floor(py) * fogSide + Math.floor(px)],
		).toBeGreaterThan(0.95);
		expect(walkedFog[0]).toBe(0);
		expect(blankFog.every((value) => value === 0)).toBe(true);
		const between = walkedFog.filter(
			(value) => value > 0.05 && value < 0.95,
		).length;
		expect(between).toBeGreaterThan(40);
		// The edge is feathered: no jump of more than a third between neighbouring samples.
		let steepest = 0;
		for (let at = 1; at < walkedFog.length; at++)
			if (at % fogSide !== 0)
				steepest = Math.max(
					steepest,
					Math.abs((walkedFog[at] ?? 0) - (walkedFog[at - 1] ?? 0)),
				);
		expect(steepest).toBeLessThan(0.34);
	});

	it("shows the parchment over a blank mask and the terrain over a walked tile", () => {
		const side = fogSideInPixels;
		expect(pixelAt(blankPicture, side, 2560, -2560)).toEqual([...parchment]);
		const shown = pixelAt(walkedPicture, side, 2560, -2560);
		const ground = pixelAt(groundPixels, side, 2560, -2560);
		for (let channel = 0; channel < 3; channel++)
			expect(
				Math.abs((shown[channel] ?? 0) - (ground[channel] ?? 0)),
			).toBeLessThan(3);
		expect(pixelAt(walkedPicture, side, 18000, 10000)).toEqual([...parchment]);
	});
});

describe("the labels of the map", () => {
	// Each seed's ring and places are built once, outside the timed tests (M-2246).
	beforeAll(() => {
		for (const seed of [1, 7, 11, 12]) placesOf(seed);
	});

	const msg = (key: string) => key;

	it("names the biomes always and the places by what is known of them", () => {
		const places = createPlaceStates();
		const explored = createExplored();
		const labels = mapLabels({ seed: 7, explored, places, msg });
		expect(labels.filter((label) => label.kind === "biome")).toHaveLength(4);
		expect(
			labels
				.filter((label) => label.kind === "place")
				.map((label) => label.state),
		).toEqual(["heard", "heard", "heard"]);
		expect(
			labels.find((label) => label.text === "WORLDBIOMETHISTLEWAKE")?.state,
		).toBe("far");
		markExplored(explored, 3000, -2200);
		visitPlaces(places, 1030, 1030);
		const later = mapLabels({ seed: 7, explored, places, msg });
		expect(
			later.find((label) => label.text === "WORLDBIOMETHISTLEWAKE")?.state,
		).toBe("walked");
		expect(
			later.find((label) => label.text === "worldPlaceThistlewakeFord")?.state,
		).toBe("visited");
	});

	it("marks the camps the history named, as visited places, only when given", () => {
		const places = createPlaceStates();
		const explored = createExplored();
		const camps = [{ name: "Ashwick", x: 2000, y: 3000 }];
		const without = mapLabels({ seed: 7, explored, places, msg });
		expect(without.some((label) => label.text === "Ashwick")).toBe(false);
		const withCamps = mapLabels({ seed: 7, explored, places, camps, msg });
		const named = withCamps.find((label) => label.text === "Ashwick");
		expect(named).toMatchObject({ kind: "place", state: "visited" });
	});

	it("writes each biome's name inside that biome, wherever the seed lays it (M-2246)", () => {
		for (const seed of [1, 7, 11, 12]) {
			const labels = mapLabels({
				seed,
				explored: createExplored(),
				places: createPlaceStates(),
				// Real names: the fit pass measures the text, so a catalog key would be far too wide.
				msg: (key) => (en as Record<string, string>)[key] ?? key,
			});
			for (const [at, id] of biomeIds.entries()) {
				const label = labels.filter((each) => each.kind === "biome")[at];
				if (!label) throw new Error(`No label for ${id}`);
				// Back from the picture to the plan: north up, the Broad's square spread over mapSide pixels.
				// A name pulled in from the frame's edge may only keep an end of it on its ground.
				const half = biomeBox(label, 1).w / 2;
				const y = 16384 - (label.py / mapSide) * (16384 - planMinY);
				const on = [-half, 0, half].map((shift) =>
					biomeOf(
						seed,
						planMinX + ((label.px + shift) / mapSide) * (22528 - planMinX),
						y,
					),
				);
				expect(on, `${id} seed ${seed}`).toContain(id);
			}
		}
	});

	it("places a point in the source raster, north up", () => {
		expect(toMapPixel(planMinX, 16384)).toEqual({ px: 0, py: 0 });
		expect(toMapPixel(22528, planMinY)).toEqual({ px: mapSide, py: mapSide });
	});

	it("puts place anchors on the picture, east to the right (M-2231)", () => {
		const labels = mapLabels({
			seed: 7,
			explored: createExplored(),
			places: createPlaceStates(),
			msg,
		});
		const { px, py } = toMapPixel(7158, 3082);
		expect(labels).toContainEqual({
			kind: "place",
			text: "worldPlaceFurrowMarket",
			px,
			py,
			state: "heard",
		});
	});

	it("draws a dotted ring for a place heard of and a filled one for a place visited", () => {
		const calls: string[] = [];
		const context = new Proxy({} as LabelContext, {
			get: (_target, name: string) =>
				name === "measureText" ? () => ({ width: 8 }) : () => calls.push(name),
			set: () => true,
		});
		drawMapLabels(
			context,
			[
				{ kind: "place", text: "Ford", px: 10, py: 10, state: "visited" },
				{ kind: "place", text: "Market", px: 50, py: 50, state: "heard" },
				{ kind: "biome", text: "AB", px: 80, py: 80, state: "far" },
			],
			"serif",
		);
		expect(calls.filter((call) => call === "setLineDash")).toHaveLength(2);
		expect(calls.filter((call) => call === "fillText")).toHaveLength(4);
	});
});
