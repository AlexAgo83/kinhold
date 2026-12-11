// The fog of the world map: the explored tiles as a soft mask, rebuilt only when the company has walked somewhere new.

import { tileColumns, tileRows } from "../sim/world/world-plan";
import { type Explored, isExplored } from "../sim/world-explored";

/** Fog samples across the plan: eight to a tile, so the feather of the edge is about one tile wide. */
const perTile = 8;
export const fogSide = tileColumns * perTile;
/** How far the box blur reaches, in fog samples, and how many times it runs. */
const blurReach = 3;
const blurPasses = 2;
/** The blurred value below which the ground stays fogged and above which it shows in full. */
const fogged = 0.12;
const shown = 0.62;
/** How far the wobble of the edge moves the thresholds, so the edge does not follow the tile grid. */
const wobble = 0.12;
/** The lattice of the wobble, in fog samples. */
const wobbleGrid = 5;

function hash(column: number, row: number): number {
	let h = Math.imul(column, 374761393) ^ Math.imul(row, 668265263);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise, 0 to 1, on a lattice of `wobbleGrid` samples. */
function noise(column: number, row: number): number {
	const x = column / wobbleGrid;
	const y = row / wobbleGrid;
	const x0 = Math.floor(x);
	const y0 = Math.floor(y);
	const fx = x - x0;
	const fy = y - y0;
	const sx = fx * fx * (3 - 2 * fx);
	const sy = fy * fy * (3 - 2 * fy);
	const top = hash(x0, y0) * (1 - sx) + hash(x0 + 1, y0) * sx;
	const bottom = hash(x0, y0 + 1) * (1 - sx) + hash(x0 + 1, y0 + 1) * sx;
	return top * (1 - sy) + bottom * sy;
}

const scratch = new Float32Array(fogSide * fogSide);

/** One separable box blur pass of `from` into `into` (rows, then columns through the scratch buffer). */
function blur(from: Float32Array, into: Float32Array) {
	const taps = 2 * blurReach + 1;
	for (let row = 0; row < fogSide; row++)
		for (let column = 0; column < fogSide; column++) {
			let sum = 0;
			for (let k = -blurReach; k <= blurReach; k++) {
				const at = Math.min(fogSide - 1, Math.max(0, column + k));
				sum += from[row * fogSide + at] as number;
			}
			scratch[row * fogSide + column] = sum / taps;
		}
	for (let row = 0; row < fogSide; row++)
		for (let column = 0; column < fogSide; column++) {
			let sum = 0;
			for (let k = -blurReach; k <= blurReach; k++) {
				const at = Math.min(fogSide - 1, Math.max(0, row + k));
				sum += scratch[at * fogSide + column] as number;
			}
			into[row * fogSide + column] = sum / taps;
		}
}

/**
 * Writes the fog of an explored mask into `fog` (fogSide squared samples, line 0 the northern one): 1 where the ground
 * shows, 0 where it is blank parchment, a soft edge between. Allocates nothing but one scratch buffer kept for the module.
 */
export function paintFog(explored: Explored, fog: Float32Array) {
	for (let line = 0; line < fogSide; line++) {
		const tileRow = tileRows - 1 - Math.floor(line / perTile);
		for (let column = 0; column < fogSide; column++)
			fog[line * fogSide + column] = isExplored(
				explored,
				Math.floor(column / perTile),
				tileRow,
			)
				? 1
				: 0;
	}
	for (let pass = 0; pass < blurPasses; pass++) blur(fog, fog);
	for (let line = 0; line < fogSide; line++)
		for (let column = 0; column < fogSide; column++) {
			const index = line * fogSide + column;
			const move = (noise(column, line) - 0.5) * wobble;
			const t = Math.min(
				1,
				Math.max(
					0,
					((fog[index] as number) + move - fogged) / (shown - fogged),
				),
			);
			fog[index] = t * t * (3 - 2 * t);
		}
}
