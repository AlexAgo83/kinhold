import { basinLakes } from "./basin-lakes";
import { coldLake } from "./biome-lantern";
import { coarseHeightAt } from "./coarse-field";
import { seaLevel } from "./island";

/** Metres over the sea level that still count as wet: the beach below it is no place for a plant. */
const seaMargin = 1.5;
/** Metres past a lake's radius, and over its level, that still count as its shore. */
const shoreReach = 8;
const shoreRise = 2;

/**
 * Whether a point of the plan stands in open water: the sea, a lake of the basins or the cold lake of
 * Lanternfell, shore included. Plants, bushes and loot keep out of it (docs/design/world-map).
 */
export function standingWater(seed: number, x: number, y: number): boolean {
	const ground = coarseHeightAt(seed, x, y);
	if (ground < seaLevel + seaMargin) return true;
	for (const lake of [coldLake(seed), ...basinLakes(seed)]) {
		const reach = lake.radius + shoreReach;
		if ((x - lake.x) ** 2 + (y - lake.y) ** 2 > reach * reach) continue;
		if (ground < lake.level + shoreRise) return true;
	}
	return false;
}
