import { basinLakes } from "./basin-lakes";
import { coarseHeightAt } from "./coarse-field";
import { hashUnit } from "./hash";
import { islandLand, seaLevel } from "./island";
import { nearestWithin, waterways } from "./polylines";
import { planMaxX, planMinX } from "./world-plan";

/**
 * Where a world seed starts (M-2201): a spot found on the generated world rather than a fixed square. The
 * candidates lie on a `step` metre grid within `reach` metres of the island centre; a candidate is dry inland
 * ground (`islandLand` 1, `dryAbove` metres over the sea level), gentle (no slope over `steepest` across
 * `span` metres round it), off any river or lake by `waterLeast` metres and with water (a river or a basin
 * lake) within `waterMost` metres. Among them the seed picks one: the lowest of the distance to the centre (as
 * a share of `reach`), a hash of the seed and the spot weighted by `chance`, and the distance to the water (as
 * a share of `waterMost`) weighted by `thirst`, so the start is near the middle and near water, but not always
 * at the same place. Only integer hashing, square roots and the coarse field.
 */
export type StartSite = {
	x: number;
	y: number;
	/** The coarse ground at the spot, in metres. */
	ground: number;
	/** The steepest grade round the spot, as a share (0.05 is 5 percent). */
	slope: number;
	/** The distance to the nearest river or basin lake shore, in metres. */
	water: number;
};

const centreX = (planMinX + planMaxX) / 2;
const centreY = 0;
const reach = 5000;
const step = 256;
const span = 128;
const steepest = 0.05;
const dryAbove = 20;
const waterLeast = 150;
const waterMost = 1000;
const chance = 0.6;
const thirst = 0.4;
const layerStart = 91;

/** The steepest grade between the spot and the ground `span` metres away in eight directions. */
function slopeAt(seed: number, x: number, y: number, ground: number): number {
	const diagonal = span * Math.SQRT1_2;
	let worst = 0;
	for (const [dx, dy] of [
		[span, 0],
		[-span, 0],
		[0, span],
		[0, -span],
		[diagonal, diagonal],
		[diagonal, -diagonal],
		[-diagonal, diagonal],
		[-diagonal, -diagonal],
	] as const)
		worst = Math.max(
			worst,
			Math.abs(coarseHeightAt(seed, x + dx, y + dy) - ground) / span,
		);
	return worst;
}

/** The distance from a spot to the nearest river or basin lake shore, or infinity past `waterMost`. */
function waterDistance(seed: number, x: number, y: number): number {
	let nearest = Math.sqrt(
		nearestWithin(waterways(seed).rivers, x, y, waterMost),
	);
	for (const lake of basinLakes(seed)) {
		const dx = x - lake.x;
		const dy = y - lake.y;
		nearest = Math.min(
			nearest,
			Math.max(0, Math.sqrt(dx * dx + dy * dy) - lake.radius),
		);
	}
	return nearest;
}

const cache = new Map<number, StartSite>();

/** The start of a world seed, searched once. */
export function startSite(seed: number): StartSite {
	const known = cache.get(seed);
	if (known) return known;
	let best: StartSite | undefined;
	let bestScore = Number.POSITIVE_INFINITY;
	const cells = Math.floor(reach / step);
	for (let row = -cells; row <= cells; row++)
		for (let column = -cells; column <= cells; column++) {
			const x = centreX + column * step;
			const y = centreY + row * step;
			const fromCentre = Math.sqrt(
				column * step * (column * step) + row * step * (row * step),
			);
			if (fromCentre > reach) continue;
			// The cheapest tests first: the water only adds to the score, and the hash costs nothing.
			const base =
				fromCentre / reach + chance * hashUnit(seed, layerStart, column, row);
			if (base >= bestScore) continue;
			if (islandLand(seed, x, y) < 1) continue;
			const ground = coarseHeightAt(seed, x, y);
			if (ground < seaLevel + dryAbove) continue;
			const water = waterDistance(seed, x, y);
			if (water < waterLeast || water > waterMost) continue;
			const score = base + (thirst * water) / waterMost;
			if (score >= bestScore) continue;
			const slope = slopeAt(seed, x, y, ground);
			if (slope > steepest) continue;
			best = { x, y, ground, slope, water };
			bestScore = score;
		}
	if (!best) throw new Error(`No start site for seed ${seed}`);
	if (cache.size >= 4) cache.delete(cache.keys().next().value as number);
	cache.set(seed, best);
	return best;
}
