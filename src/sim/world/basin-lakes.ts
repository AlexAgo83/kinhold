import { coarseHeightAt } from "./coarse-field";
import { islandLand } from "./island";
import { nearestWithin, waterways } from "./polylines";
import { coldLakeOf } from "./seed-places";
import { planMaxX, planMinX, planMinY } from "./world-plan";

/**
 * The lakes of the hollows of a seed (docs/design/world-map): a flat sheet of water filling a hollow of
 * the coarse ground, drawn by the renderer as the cold lake is. Nothing is carved: the level lies a little
 * under the lowest ground of the ring that bounds the lake, so the water never stands above its shore and
 * never reaches the radius it is cut at.
 */
export type BasinLake = { x: number; y: number; radius: number; level: number };

/** A lake's radius in metres; its ring is sampled in these 16 directions (literals, no sin or cos). */
const radius = 900;
/** The lattice the hollows are looked for on, the most lakes of a seed and the least distance between two, in metres. */
const lattice = 750;
const most = 6;
const apart = 5000;
const planSpan = 32768;
const directions: readonly (readonly [number, number])[] = [
	[1.0, 0.0],
	[0.9239, 0.3827],
	[0.7071, 0.7071],
	[0.3827, 0.9239],
	[0.0, 1.0],
	[-0.3827, 0.9239],
	[-0.7071, 0.7071],
	[-0.9239, 0.3827],
	[-1.0, 0.0],
	[-0.9239, -0.3827],
	[-0.7071, -0.7071],
	[-0.3827, -0.9239],
	[-0.0, -1.0],
	[0.3827, -0.9239],
	[0.7071, -0.7071],
	[0.9239, -0.3827],
];
/** The middle must be this much lower than the lowest of the ring, in metres, to hold water. */
const least = 2;
/** The level lies this far under the lowest shore, in metres. */
const margin = 0.3;
/** The cold lake of Lanternfell (coarse-field.ts `nearLake`) and how far a basin lake keeps from it, in metres. */
const coldKeep = 3500;

const cache = new Map<number, BasinLake[]>();

/** The basin lakes of one seed, built once. */
export function basinLakes(seed: number): BasinLake[] {
	const known = cache.get(seed);
	if (known) return known;
	// Every hollow of the coarse ground on a lattice: the middle that a ring stands highest over. The bowls of
	// macro-relief.ts are only a few tens of metres deep and the ground of a biome moves more than that, so the
	// bowls themselves seldom hold water, and the lakes are found wherever the ground really is lowest.
	const waters = waterways(seed);
	const found: (BasinLake & { depth: number })[] = [];
	for (let y = planMinY; y < planMinY + planSpan; y += lattice)
		for (let x = planMinX; x < planMaxX; x += lattice) {
			if (!standsOnLand(seed, x, y, radius)) continue;
			// A river's own valley is a hollow too, and its water is the river's: keep clear of every river. Every river
			// within the clearance counts: the grid cell of the middle lists only those within its reach, about 100 m,
			// and a lake 85 m over a river 880 m from its middle drowned the river's gorge in walls of water (M-2226).
			if (
				nearestWithin(waters.rivers, x, y, radius * 2) <
				Number.POSITIVE_INFINITY
			)
				continue;
			// A road is not laid through a lake either: every road within the lake's clearance counts, not only
			// those listed in the grid cell of its middle.
			if (
				nearestWithin(waters.roads, x, y, radius * 1.5) <
				Number.POSITIVE_INFINITY
			)
				continue;
			const lowest = Math.min(
				...directions.map(([dx, dy]) =>
					coarseHeightAt(seed, x + dx * radius, y + dy * radius),
				),
			);
			const level = lowest - margin;
			const depth = level - coarseHeightAt(seed, x, y);
			if (depth >= least) found.push({ x, y, radius, level, depth });
		}
	found.sort((a, b) => b.depth - a.depth);
	const lakes: BasinLake[] = [];
	for (const { depth, ...lake } of found) {
		void depth;
		if (lakes.length >= most) break;
		if (lakes.some((one) => Math.hypot(one.x - lake.x, one.y - lake.y) < apart))
			continue;
		lakes.push(lake);
	}
	if (cache.size >= 4) cache.delete(cache.keys().next().value as number);
	cache.set(seed, lakes);
	return lakes;
}

/** Whether a lake of this radius at a point stands wholly on land, away from the cold lake. */
function standsOnLand(
	seed: number,
	x: number,
	y: number,
	radius: number,
): boolean {
	const [coldX, coldY] = coldLakeOf(seed);
	if (Math.hypot(x - coldX, y - coldY) < coldKeep + radius) return false;
	const reach = radius * 1.2;
	if (islandLand(seed, x, y) < 1) return false;
	return directions.every(
		([dx, dy]) => islandLand(seed, x + dx * reach, y + dy * reach) >= 1,
	);
}
