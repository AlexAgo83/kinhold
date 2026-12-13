import { smoothstep } from "./biome-profile";
import { seaLevel } from "./island";

/**
 * The sea floor by depth (M-2193), as the rock of ground-rock.ts goes by slope and altitude. From the waterline down the
 * ground turns from wet earth to sand and then gravel: the meadow wears to earth over the first metre and a half, and the
 * pebble layer of the tile pixels grows from nothing half a metre over the sea level to its full weight 6 m under it.
 * Above `seaLevel + seabedTop` nothing changes. A darker tint of the wet ground is left to the renderer.
 */
export const seabedTop = 0.5;
export const seabedFull = 6;
const earthFull = 1;

/** The depth of a height under the sea level, in metres: negative above it. */
function depthOf(height: number): number {
	return seaLevel - height;
}

/** The pebble weight the sea floor lays at a height, from 0 at `seabedTop` over the sea level to 1 at `seabedFull` under it. */
export function seabedShare(height: number): number {
	return smoothstep(-seabedTop, seabedFull, depthOf(height));
}

/** The share of the meadow the water wears to earth at a height, from 0 at `seabedTop` over the sea level to 1 a metre under it. */
export function seabedEarth(height: number): number {
	return smoothstep(-seabedTop, earthFull, depthOf(height));
}
