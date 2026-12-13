import { smoothstep } from "./biome-profile";
import { simplexNoise } from "./simplex";
import { places, planMaxX, planMinX } from "./world-plan";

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
/** Under this share of the radius the shore cannot be reached, whatever the noise does. */
const inland = 1 - bend - beach - 0.02;
/** Land is kept within `keepNear` metres of a place, fading out over `keepFade` more. */
const keepNear = 900;
const keepFade = 500;
const layerCoast = 81;
const layerCoastFine = 82;

/** The cold lake of Lanternfell (coarse-field.ts `nearLake`) sits on the north edge of the plan: land is kept round it. */
const lakeX = 2048;
const lakeY = 13825;
const lakeNear = 2000;
/** The start square and its 2 km apron (the ford at 1030, 1030) are never touched by the shore, whatever the seed. */
const startX = 1030;
const startY = 1030;
const startNear = 8800;
/** The salt pan of Saltmeadow (docs/design/broad-plan.md), on the east side: land is kept round it too. */
const panX = 17408;
const panY = -6144;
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
 * out from the shore, and under every inland ground of the plan (the lowest coarse ground inland of the
 * seeds tried is -37.6 m, island.test.ts), so no inland hollow is flooded.
 */
export const seaLevel = -40;

/** The elliptic distance of a point from the middle of the island: 1 is the mean shore. */
function islandDistance(x: number, y: number): number {
	const dx = (x - centreX) / radiusX;
	const dy = (y - centreY) / radiusY;
	return Math.sqrt(dx * dx + dy * dy);
}

/** How much of a point is land, from 1 inland to 0 in the sea. */
export function islandLand(seed: number, x: number, y: number): number {
	const base = islandDistance(x, y);
	if (base < inland) return 1;
	const shore =
		base +
		(simplexNoise(seed, layerCoast, x / 9000, y / 9000, 3) - 0.5) * 2 * bend +
		(simplexNoise(seed, layerCoastFine, x / 1800, y / 1800, 2) - 0.5) * 0.04;
	let land = 1 - smoothstep(1 - beach, 1, shore);
	if (land >= 1) return 1;
	for (const place of places)
		land = Math.max(land, kept(x, y, place.x, place.y, keepNear));
	land = Math.max(land, kept(x, y, startX, startY, startNear));
	land = Math.max(land, kept(x, y, panX, panY, panNear));
	return Math.max(land, kept(x, y, lakeX, lakeY, lakeNear));
}

/** The ground height with the sea laid over it: the ground inland, the sea floor beyond the shore. */
export function withSea(
	seed: number,
	x: number,
	y: number,
	ground: number,
): number {
	const land = islandLand(seed, x, y);
	return land >= 1 ? ground : seaFloor + (ground - seaFloor) * land;
}
