import { smoothstep } from "./biome-profile";
import { hashUnit } from "./hash";
import { valueNoise } from "./noise";
import { type Point, planMaxX, planMinX, planMinY } from "./world-plan";

/**
 * The waterways and roads of the procedural Broad: the Great river, its tributary, the Long Road,
 * the north and south tracks and the Wanderhills trail of docs/design/broad-plan.md, as general
 * polylines (a line may bend back on itself, unlike the one-valued river of region.json).
 *
 * The control points come from the plan. Each is moved by seeded noise (at most about 1 km), and
 * every segment is cut into pieces of about 256 m whose inner points wander sideways a little.
 * Both moves fade to nothing next to the baked Thistlewake square, whose own river wins there, and
 * the lines are cut at its border on the exact points where the plan's lines cross it, so a
 * generated tile touching a baked one meets the same river and the same roads. Only the exact
 * operations of the determinism kit are used (no square root: distances stay squared).
 */

/** The baked square, in metres: tiles -2 to 3 on both axes. */
const bakedMin = -2048;
const bakedMax = 4096;

type Line = readonly Point[];

/**
 * The baked river enters the square at the north border and leaves at the south one on these two
 * points (read from assets/region/thistlewake/region.json); the plan's other lines are cut where
 * they cross the border.
 */
const riverLines: readonly Line[] = [
	// The Great river, north of the baked square.
	[
		[2048, 16384],
		[2555, 13302],
		[1034, 9206],
		[2048, 6164],
		[1797.68, 4096],
	],
	// The Great river, south of it.
	[
		[283.84, -2048],
		[1541, -4096],
		[2555, -7178],
		[2048, -10220],
		[3062, -13302],
		[3062, -16384],
	],
	// The tributary from the east, ending where it meets the baked square.
	[
		[9226, 7178],
		[7158, 4096],
		[4096, 1496.5],
	],
];

const roadLines: readonly Line[] = [
	// The Long Road, west of the baked square and east of it.
	[
		[-10240, -507],
		[-5130, 0],
		[-2048, -763],
	],
	[
		[4096, -1078],
		[5130, -1014],
		[9226, -2028],
		[14336, -2575],
		[17418, -1014],
		[22528, 0],
	],
	// The north track and the south track.
	[
		[527, 4096],
		[2048, 8192],
		[3062, 12288],
	],
	[
		[1063, -2048],
		[-20, -5110],
		[-1034, -9206],
		[-1034, -11274],
	],
	// The Wanderhills trail, in two pieces around the baked square.
	[
		[-8212, -14356],
		[-2048, -6164],
		[2650, -2048],
	],
	[
		[4096, -781],
		[6144, 1014],
		[12308, 7178],
		[20500, 14356],
	],
];

/** How far the noise may move a control point, in metres. */
const shiftReach = 1000;
/** How far the inner points of a segment may wander sideways, per kind, in metres. */
const wanderRiver = 120;
const wanderRoad = 40;
/** Distance from the baked square at which the moves are at full strength, squared. */
const fadeDistanceSquared = 2048 * 2048;
const pieceLength = 256;

const layerShift = 40;
const layerWander = 41;

/** How near a point must be to a river, in metres, for any of its carving to reach it. */
export const riverReach = 100;
/** The same for a road. */
export const roadReach = 14;
const gridCell = 512;
const gridSide = (planMaxX - planMinX) / gridCell;

type Index = {
	/** Four numbers per segment: ax, ay, bx, by. */
	segments: Float64Array;
	/** Per grid cell, the segments that lie within the reach of any point of the cell. */
	cells: (Int32Array | undefined)[];
};

export type Waterways = { rivers: Index; roads: Index };

const cache = new Map<number, Waterways>();

/** The waterways of one seed, built once and kept for the next calls (a pure function of the seed). */
export function waterways(seed: number): Waterways {
	const known = cache.get(seed);
	if (known) return known;
	const built = {
		rivers: buildIndex(seed, riverLines, 0, wanderRiver, riverReach),
		roads: buildIndex(
			seed,
			roadLines,
			riverLines.length,
			wanderRoad,
			roadReach,
		),
	};
	if (cache.size >= 4) cache.delete(cache.keys().next().value as number);
	cache.set(seed, built);
	return built;
}

/** The squared distance from a point to the nearest river, or infinity beyond its reach. */
export function riverDistanceSquared(
	waters: Waterways,
	x: number,
	y: number,
): number {
	return nearest(waters.rivers, x, y);
}

/** The squared distance from a point to the nearest road, or infinity beyond its reach. */
export function roadDistanceSquared(
	waters: Waterways,
	x: number,
	y: number,
): number {
	return nearest(waters.roads, x, y);
}

/** Whether any river or road lies within reach of the box (a cheap, cautious test). */
export function waterwaysTouch(
	waters: Waterways,
	minX: number,
	minY: number,
	maxX: number,
	maxY: number,
): boolean {
	return (
		anyCell(waters.rivers, minX, minY, maxX, maxY) ||
		anyCell(waters.roads, minX, minY, maxX, maxY)
	);
}

function cellOf(value: number, origin: number): number {
	const cell = Math.floor((value - origin) / gridCell);
	return cell < 0 ? 0 : Math.min(cell, gridSide - 1);
}

function anyCell(
	index: Index,
	minX: number,
	minY: number,
	maxX: number,
	maxY: number,
): boolean {
	const lastColumn = cellOf(maxX, planMinX);
	const lastRow = cellOf(maxY, planMinY);
	for (let row = cellOf(minY, planMinY); row <= lastRow; row++)
		for (let column = cellOf(minX, planMinX); column <= lastColumn; column++)
			if (index.cells[row * gridSide + column]) return true;
	return false;
}

function nearest(index: Index, x: number, y: number): number {
	const list =
		index.cells[cellOf(y, planMinY) * gridSide + cellOf(x, planMinX)];
	if (!list) return Number.POSITIVE_INFINITY;
	const segments = index.segments;
	let best = Number.POSITIVE_INFINITY;
	for (let k = 0; k < list.length; k++) {
		const at = (list[k] as number) * 4;
		const ax = segments[at] as number;
		const ay = segments[at + 1] as number;
		const dx = (segments[at + 2] as number) - ax;
		const dy = (segments[at + 3] as number) - ay;
		const length = dx * dx + dy * dy;
		let t = length === 0 ? 0 : ((x - ax) * dx + (y - ay) * dy) / length;
		t = t < 0 ? 0 : Math.min(t, 1);
		const px = ax + t * dx - x;
		const py = ay + t * dy - y;
		const distance = px * px + py * py;
		if (distance < best) best = distance;
	}
	return best;
}

/** How strongly the moves apply at a point: nothing on the baked square, full beyond 2 km of it. */
function fade(x: number, y: number): number {
	const dx = x < bakedMin ? bakedMin - x : x > bakedMax ? x - bakedMax : 0;
	const dy = y < bakedMin ? bakedMin - y : y > bakedMax ? y - bakedMax : 0;
	return Math.min((dx * dx + dy * dy) / fadeDistanceSquared, 1);
}

/** The points of every line of one kind after the moves, and the segments between them. */
function buildIndex(
	seed: number,
	lines: readonly Line[],
	firstLine: number,
	wander: number,
	reach: number,
): Index {
	const list: number[] = [];
	lines.forEach((line, lineNumber) => {
		const moved = line.map(([x, y], point): Point => {
			const strength = fade(x, y) * shiftReach * 2;
			const key = (firstLine + lineNumber) * 64 + point;
			return [
				x + (hashUnit(seed, layerShift, key, 0) - 0.5) * strength,
				y + (hashUnit(seed, layerShift, key, 1) - 0.5) * strength,
			];
		});
		let previous = moved[0] as Point;
		for (let point = 1; point < moved.length; point++) {
			const [ax, ay] = moved[point - 1] as Point;
			const [bx, by] = moved[point] as Point;
			const dx = bx - ax;
			const dy = by - ay;
			const run = Math.max(Math.abs(dx), Math.abs(dy));
			const pieces = Math.max(1, Math.ceil(run / pieceLength));
			for (let piece = 1; piece <= pieces; piece++) {
				let x = ax + (dx * piece) / pieces;
				let y = ay + (dy * piece) / pieces;
				if (piece < pieces) {
					// The inner points wander sideways, along the normal (dy, -dx) of the segment.
					const sway =
						(valueNoise(seed, layerWander, x / 900, y / 900) - 0.5) *
						2 *
						wander *
						fade(x, y);
					x += (sway * dy) / run;
					y -= (sway * dx) / run;
				}
				list.push(previous[0], previous[1], x, y);
				previous = [x, y];
			}
		}
	});
	const segments = Float64Array.from(list);
	const buckets: number[][] = Array.from(
		{ length: gridSide * gridSide },
		() => [],
	);
	for (let k = 0; k < segments.length / 4; k++) {
		const ax = segments[k * 4] as number;
		const ay = segments[k * 4 + 1] as number;
		const bx = segments[k * 4 + 2] as number;
		const by = segments[k * 4 + 3] as number;
		const lastColumn = cellOf(Math.max(ax, bx) + reach, planMinX);
		const lastRow = cellOf(Math.max(ay, by) + reach, planMinY);
		for (
			let row = cellOf(Math.min(ay, by) - reach, planMinY);
			row <= lastRow;
			row++
		)
			for (
				let column = cellOf(Math.min(ax, bx) - reach, planMinX);
				column <= lastColumn;
				column++
			)
				(buckets[row * gridSide + column] as number[]).push(k);
	}
	return {
		segments,
		cells: buckets.map((bucket) =>
			bucket.length > 0 ? Int32Array.from(bucket) : undefined,
		),
	};
}

/** Carving profiles shared by the coarse field and the tiles, from squared distances. */
export const valleyReach = 96;
export const channelReach = 24;
export const bedReach = 14;
export const roadBedHalf = 4;

/** 1 at the line, falling to 0 at `reach` metres: a cubic step on the squared distance. */
export function falloff(distanceSquared: number, reach: number): number {
	return 1 - smoothstep(0, reach * reach, distanceSquared);
}

/** The road bed: full within `roadBedHalf` metres of a road, gone at three times that. */
export function roadBed(distanceSquared: number): number {
	const inner = roadBedHalf * roadBedHalf;
	return 1 - smoothstep(inner, inner * 9, distanceSquared);
}
