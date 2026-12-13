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

/**
 * The surface of the open water over a point, in metres: the sea level where the ground lies under it, a lake's
 * level within its radius, and minus infinity on dry ground. What a body swims in besides the rivers (M-2202).
 */
export function standingLevel(seed: number, x: number, y: number): number {
	let level = Number.NEGATIVE_INFINITY;
	if (coarseHeightAt(seed, x, y) < seaLevel) level = seaLevel;
	for (const lake of [coldLake(seed), ...basinLakes(seed)]) {
		const dx = x - lake.x;
		const dy = y - lake.y;
		if (dx * dx + dy * dy <= lake.radius * lake.radius)
			level = Math.max(level, lake.level);
	}
	return level;
}
