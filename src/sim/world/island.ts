import { smoothstep } from "./biome-profile";
import { coldLakeOf, placesOf, saltPanOf } from "./seed-places";
import { simplexNoise } from "./simplex";
import { planMaxX, planMinX } from "./world-plan";

/**
 * The shore of the procedural Broad (docs/design/world-map): one island with the start region near its
 * middle, the three biomes round it and the sea on every side. `islandLand` is 1 over the whole inland, so
 * the ground there (and every pinned checksum of it) does not move, and falls to 0 across a narrow beach
 * band. The coast is bent by the seed with value noise only, no sin or cos, so every engine agrees.
 */
const centreX = (planMinX + planMaxX) / 2;
const centreY = 0;
/** The mean radii, in metres: the island spans about 28 km of the 32.7 km plan, so the sea shows on every side. */
const radiusX = 13800;
const radiusY = 13800;
/** How far noise may move the shore, as a share of the radius. */
const bend = 0.16;
/** The width of the beach band, as a share of the radius (about 600 m). */
const beach = 600 / radiusX;
/** The shelf inland of the beach where the relief rises from the shore, as a share of the radius (about 2 km). */
const shelf = 2000 / radiusX;
/** Under this share of the radius the shore and its shelf cannot be reached, whatever the noise does. */
const inland = 1 - bend - beach - shelf - 0.02;
/** Land is kept within `keepNear` metres of a place, fading out over `keepFade` more. */
const keepNear = 900;
const keepFade = 500;
const layerCoast = 81;
const layerCoastFine = 82;

/** Land is kept round the cold lake of Lanternfell and the salt pan of Saltmeadow, wherever the seed puts them. */
const lakeNear = 2000;
const panNear = 1800;

function kept(
	x: number,
	y: number,
	px: number,
	py: number,
	near: number,
): number {
	const dx = x - px;
	const dy = y - py;
	const distance = Math.sqrt(dx * dx + dy * dy);
	return distance < near + keepFade
		? 1 - smoothstep(near, near + keepFade, distance)
		: 0;
}

/** The height of the sea floor beyond the beach, in metres. */
export const seaFloor = -60;

/**
 * The height of the water surface, in metres: 20 m over the sea floor, so the beach slope cuts it a little
 * out from the shore, and under every inland ground: coarse-field.ts holds inland ground 4 m over it
 * (island.scenario.test.ts), so no inland hollow is flooded.
 */
export const seaLevel = -40;

/** The elliptic distance of a point from the middle of the island: 1 is the mean shore. */
function islandDistance(x: number, y: number): number {
	const dx = (x - centreX) / radiusX;
	const dy = (y - centreY) / radiusY;
	return Math.sqrt(dx * dx + dy * dy);
}

/**
 * A point of the coast: `land` is how much of it is land, from 1 inland to 0 in the sea, and `relief` how much of its
 * relief above the shore datum it keeps, from 0 at the waterline to 1 once the shelf is crossed, so a coast is a beach
 * and a plain before it is a mountain. Land kept round the places (the start's ford is one), the salt pan and the cold lake
 * keeps its full relief.
 */
function coast(
	seed: number,
	x: number,
	y: number,
	bare = false,
): { land: number; relief: number } {
	const base = islandDistance(x, y);
	if (base < inland) return { land: 1, relief: 1 };
	const shore =
		base +
		(simplexNoise(seed, layerCoast, x / 9000, y / 9000, 3) - 0.5) * 2 * bend +
		(simplexNoise(seed, layerCoastFine, x / 1800, y / 1800, 2) - 0.5) * 0.04;
	let land = 1 - smoothstep(1 - beach, 1, shore);
	let relief = smoothstep(0, 1, (1 - beach - shore) / shelf);
	if (land >= 1 && relief >= 1) return { land, relief };
	if (bare) return { land, relief };
	let keep = 0;
	for (const place of placesOf(seed))
		keep = Math.max(keep, kept(x, y, place.x, place.y, keepNear));
	const [panX, panY] = saltPanOf(seed);
	const [lakeX, lakeY] = coldLakeOf(seed);
	keep = Math.max(keep, kept(x, y, panX, panY, panNear));
	keep = Math.max(keep, kept(x, y, lakeX, lakeY, lakeNear));
	land = Math.max(land, keep);
	relief = Math.max(relief, keep);
	return { land, relief };
}

/** How much of a point is land, from 1 inland to 0 in the sea. */
export function islandLand(seed: number, x: number, y: number): number {
	return coast(seed, x, y).land;
}

/**
 * The land of the coast alone, before any is kept round the places, the salt pan and the cold lake: what the biome
 * layout is fitted on and the places are set on (biome-layout.ts), since the places it keeps land for are placed by it.
 */
export function bareLand(seed: number, x: number, y: number): number {
	return coast(seed, x, y, true).land;
}

/**
 * The central swell (M-2200): the inland rises gently toward the middle of the island, `swellHeight` metres at the
 * centre, by a smoothstep of the elliptic distance that is flat at the top and reaches 0 at `inland`, before the
 * shelf and the shore: the coast, the beach and the sea floor do not move. Its steepest slope is 1.5 x 40 m over
 * 8.7 km, 0.7 percent, under what a road or the start meadow notices; it only adds height, so no inland hollow
 * sinks toward the sea level, and it falls away from the centre, so the rivers still run down to the sea.
 */
export const swellHeight = 40;
export function swell(x: number, y: number): number {
	const distance = islandDistance(x, y);
	return distance >= inland
		? 0
		: swellHeight * (1 - smoothstep(0, inland, distance));
}

/** The height every shore rises from: 4 m over the water, so the first stretch of the shelf stays dry. */
const shoreDatum = seaLevel + 4;

/**
 * The ground height with the sea laid over it: the ground inland raised by the central swell, a shelf rising from
 * the shore, the sea floor beyond.
 */
export function withSea(
	seed: number,
	x: number,
	y: number,
	ground: number,
): number {
	const { land, relief } = coast(seed, x, y);
	if (land >= 1 && relief >= 1) return ground + swell(x, y);
	const shaped = shoreDatum + (ground - shoreDatum) * relief;
	return seaFloor + (shaped - seaFloor) * land;
}
