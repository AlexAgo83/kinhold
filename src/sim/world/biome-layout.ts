import { smoothstep } from "./biome-profile";
import { hashUnit } from "./hash";
import { simplexNoise } from "./simplex";

/**
 * The biome layout of the island (docs/design/world-map): Thistlewake is a core round the start square,
 * and three sectors lie round it, Lanternfell north and west, Saltmeadow east and Ochre Steps south. The
 * seed bends the core and moves the borders between the sectors; the plan's places keep their biome for
 * any seed (coarse-field.test.ts). Only the exact operations of the determinism kit are used: the sectors
 * are cut by a pseudo-angle (a ratio, not atan2), so every engine agrees.
 */
const coreX = 1024;
const coreY = 1024;
/** The mean radius of the core, in metres, and how far noise bends it as a share of that. */
const coreRadius = 8300;
const coreBend = 0.2;
/** Whatever the noise does, the start square (a box 4.8 km either side of its middle, the 8 km square and a margin) stay Thistlewake. */
const squareX = 1024;
const squareY = 1024;
const squareHalf = 4800;
/** So does the plan's furrow market, which the core may otherwise leave. */
const marketX = 7158;
const marketY = 3082;
const marketNear = 1500;
/** The width over which one biome fades into the next, in metres. */
const fade = 900;
/** The width of the foothills, over which the heights of two biomes blend (coarse-field.ts): a mountain edge is a slope, not a wall. */
export const foothillFade = 3600;
/** The borders in pseudo-angle (0 east, 1 north, 2 west, 3 south), before the seed moves them. */
const bordersFrom = [0.45, 2.25, 3.6] as const;
/** How far the seed moves a border and how far noise wobbles it, in pseudo-angle units. */
const jitter = 0.1;
const wobble = 0.08;
const layerCore = 85;
const layerBorder = 86;
const layerWobble = 87;

/** A monotonic stand-in for the angle: 0 east, 1 north, 2 west, 3 south, 4 east again. */
function pseudoAngle(dx: number, dy: number): number {
	const ratio = dx / (Math.abs(dx) + Math.abs(dy) || 1);
	return dy >= 0 ? 1 - ratio : 3 + ratio;
}

/** The signed distance from `border` along the circle of length 4, in [-2, 2). */
function around(angle: number, border: number): number {
	const shifted = angle - border + 2;
	return shifted - 4 * Math.floor(shifted / 4) - 2;
}

/**
 * The weights of Lanternfell, Saltmeadow, Ochre Steps and Thistlewake at a point, in that order; they sum to 1. They
 * fade over `width` metres (900 unless a wider blend is asked for, as the heights do with `foothillFade`).
 */
export function layoutWeights(
	seed: number,
	x: number,
	y: number,
	width = fade,
): [number, number, number, number] {
	const dx = x - coreX;
	const dy = y - coreY;
	const distance = Math.sqrt(dx * dx + dy * dy);
	const radius =
		coreRadius *
		(1 +
			(simplexNoise(seed, layerCore, x / 6000, y / 6000, 3) - 0.5) *
				2 *
				coreBend);
	let core = 1 - smoothstep(-width / 2, width / 2, distance - radius);
	const ex = Math.max(Math.abs(x - squareX) - squareHalf, 0);
	const ey = Math.max(Math.abs(y - squareY) - squareHalf, 0);
	const square = 1 - smoothstep(0, width / 2, Math.sqrt(ex * ex + ey * ey));
	const mx = x - marketX;
	const my = y - marketY;
	const market =
		1 -
		smoothstep(
			marketNear,
			marketNear + width / 2,
			Math.sqrt(mx * mx + my * my),
		);
	core = Math.max(core, square, market);
	if (core >= 1) return [0, 0, 0, 1];
	const half = width / 2 / (Math.max(distance, 3000) * 1.5708);
	const angle =
		pseudoAngle(dx, dy) +
		(simplexNoise(seed, layerWobble, x / 5000, y / 5000, 3) - 0.5) * 2 * wobble;
	const border = (index: number) =>
		(bordersFrom[index] as number) +
		(hashUnit(seed, layerBorder, index, 0) - 0.5) * 2 * jitter;
	const past = (index: number) =>
		smoothstep(-half, half, around(angle, border(index)));
	const lanternfell = past(0) * (1 - past(1));
	const ochre = past(1) * (1 - past(2));
	const saltmeadow = Math.max(0, 1 - lanternfell - ochre);
	const outside = 1 - core;
	return [lanternfell * outside, saltmeadow * outside, ochre * outside, core];
}
