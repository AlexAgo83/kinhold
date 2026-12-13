import { smoothstep } from "./biome-profile";
import { hashUnit } from "./hash";
import { seaLevel } from "./island";
import { valueNoise } from "./noise";
import { lattice, routeRiver } from "./river-route";
import { cutAtCoast } from "./road-coast";
import { startSquareMax, startSquareMin } from "./start-square";
import { type Point, places, planMaxX, planMinX, planMinY } from "./world-plan";

/**
 * The waterways and roads of the procedural Broad: the Great river, its tributary, the Long Road,
 * the north and south tracks and the Wanderhills trail of docs/design/broad-plan.md, as general
 * polylines (a line may bend back on itself, unlike the one-valued river the baked square had).
 *
 * The control points come from the plan. Each is moved by seeded noise (at most about 1 km), and
 * every segment is cut into pieces of about 256 m whose inner points wander sideways a little.
 * Both moves fade to nothing next to the start square, whose own river wins there (start-river.ts), and
 * the lines are cut at its border on the exact points where the plan's lines cross it, so the tiles
 * on both sides of the border meet the same river and the same roads. Only the exact
 * operations of the determinism kit are used (no square root: distances stay squared).
 */

type Line = readonly Point[];

/** A point where the Great river leaves the start square, with the unit direction it leaves in. */
export type RiverExit = { x: number; y: number; dx: number; dy: number };

type Exit = RiverExit;

/**
 * Where the Great river crosses the south and the north border of the start square, and the unit
 * direction (`dx`, `dy`) it leaves the square in. They are fixed here (M-2033), so the river outside
 * the square and the river generated across it (start-river.ts) meet on the same points whatever the
 * square holds; they are the points where the baked river crossed the border (the baked square was deleted
 * in M-2067).
 */
export const riverExits: readonly [RiverExit, RiverExit] = [
	{ x: 283.84, y: -2048, dx: -0.2054, dy: -0.9787 },
	{ x: 1797.68, y: 4096, dx: 0.2923, dy: 0.9563 },
];

const [southExit, northExit] = riverExits;

// The Great river, north of the baked square.
const greatRiverNorth: Line = [
	[2048, 16384],
	[2555, 13302],
	[1034, 9206],
	[2048, 6164],
	[northExit.x, northExit.y],
];
// The Great river, south of it.
const greatRiverSouth: Line = [
	[southExit.x, southExit.y],
	[1541, -4096],
	[2555, -7178],
	[2048, -10220],
	[3062, -13302],
	[3062, -16384],
];

const riverLines: readonly Line[] = [
	greatRiverNorth,
	greatRiverSouth,
	// The tributary from the east, ending where it meets the baked square.
	[
		[9226, 7178],
		[7158, 4096],
		[4096, 1496.5],
	],
];

/**
 * The lines that join a baked line at a border: the end of the line that touches it leaves the
 * border in the baked line's own direction and then bends towards the next control point, so the
 * baked river and the generated one meet without a kink.
 */
const exits = new Map<Line, { start?: Exit; end?: Exit }>([
	[greatRiverNorth, { end: northExit }],
	[greatRiverSouth, { start: southExit }],
]);

const roadLines: readonly Line[] = [
	// The Long Road, one line from the west edge to the east edge of the plan, across the start square.
	[
		[-10240, -507],
		[-5130, 0],
		[-2048, -763],
		[1030, -400],
		[4096, -1078],
		[5130, -1014],
		[9226, -2028],
		[14336, -2575],
		[17418, -1014],
		[22528, 0],
	],
	// The north track and the south track both start at the ford, where they meet.
	[
		[1030, 1030],
		[527, 4096],
		[2048, 8192],
		[3062, 12288],
	],
	[
		[1030, 1030],
		[1063, -2048],
		[-20, -5110],
		[-1034, -9206],
		[-1034, -11274],
	],
	// The Wanderhills trail, one line from the south-west corner to the north-east corner, across the square.
	[
		[-8212, -14356],
		[-2048, -6164],
		[2650, -2048],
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

export type Index = {
	/** Four numbers per segment: ax, ay, bx, by. */
	segments: Float64Array;
	/** Per grid cell, the segments that lie within the reach of any point of the cell. */
	cells: (Int32Array | undefined)[];
};

/**
 * The roads again, with the reach of the grade of road-grade.ts: the ground within this many metres
 * of a road is blended towards the graded road in Lanternfell.
 */
export const roadGradeReach = 64;

export type Waterways = { rivers: Index; roads: Index; wideRoads: Index };

const cache = new Map<number, Waterways>();

/** The waterways of one seed, built once and kept for the next calls (a pure function of the seed). */
export function waterways(seed: number): Waterways {
	const known = cache.get(seed);
	if (known) return known;
	const built = {
		rivers: buildIndex(
			seed,
			[...riverLines, ...seededLines(seed)],
			0,
			wanderRiver,
			riverReach,
			true,
		),
		roads: buildIndex(
			seed,
			roadLines,
			riverLines.length,
			wanderRoad,
			roadReach,
			false,
			true,
		),
		wideRoads: buildIndex(
			seed,
			roadLines,
			riverLines.length,
			wanderRoad,
			roadGradeReach,
			false,
			true,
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

/** The nearest road segment to a point within the grade reach: its index, the place on it (0 to 1) and the squared distance. */
export type RoadHit = { segment: number; t: number; distanceSquared: number };

/** Fills `hit` with the nearest road segment within `roadGradeReach` of a point; false when there is none. */
export function roadHit(
	waters: Waterways,
	x: number,
	y: number,
	hit: RoadHit,
): boolean {
	return hitOf(waters.wideRoads, roadGradeReach, x, y, hit);
}

/** Fills `hit` with the nearest river segment within `riverReach` of a point; false when there is none. */
export function riverHit(
	waters: Waterways,
	x: number,
	y: number,
	hit: RoadHit,
): boolean {
	return hitOf(waters.rivers, riverReach, x, y, hit);
}

/** Like `riverHit`, but for any distance the river index still lists a segment for (a horizon sample's reach). */
export function riverHitWithin(
	waters: Waterways,
	x: number,
	y: number,
	reach: number,
	hit: RoadHit,
): boolean {
	return hitOf(waters.rivers, reach, x, y, hit);
}

function hitOf(
	index: Index,
	reach: number,
	x: number,
	y: number,
	hit: RoadHit,
): boolean {
	const list =
		index.cells[cellOf(y, planMinY) * gridSide + cellOf(x, planMinX)];
	if (!list) return false;
	const segments = index.segments;
	let best = Number.POSITIVE_INFINITY;
	for (let k = 0; k < list.length; k++) {
		const segment = list[k] as number;
		const at = segment * 4;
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
		if (distance < best) {
			best = distance;
			hit.segment = segment;
			hit.t = t;
		}
	}
	hit.distanceSquared = best;
	return best < reach * reach;
}

/** The river segments, four numbers each (ax, ay, bx, by), one after another along a line, downstream last. */
export function riverSegments(waters: Waterways): Float64Array {
	return waters.rivers.segments;
}

/** The road segments, four numbers each (ax, ay, bx, by), in the order of the lines: one after another along a line. */
export function roadSegments(waters: Waterways): Float64Array {
	return waters.wideRoads.segments;
}

/** Whether any road lies within the grade reach of the box (a cheap, cautious test). */
export function wideRoadsTouch(
	waters: Waterways,
	minX: number,
	minY: number,
	maxX: number,
	maxY: number,
): boolean {
	return anyCell(waters.wideRoads, minX, minY, maxX, maxY);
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

export function anyCell(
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

export function nearest(index: Index, x: number, y: number): number {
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
export function fade(x: number, y: number): number {
	const dx =
		x < startSquareMin
			? startSquareMin - x
			: x > startSquareMax
				? x - startSquareMax
				: 0;
	const dy =
		y < startSquareMin
			? startSquareMin - y
			: y > startSquareMax
				? y - startSquareMax
				: 0;
	return Math.min((dx * dx + dy * dy) / fadeDistanceSquared, 1);
}

/** Fractions along the curve at which a line that joins a baked one at a border gets a knot. */
const bendKnots = [0.2, 0.4, 0.6, 0.8];

/**
 * The knots of the quadratic curve that leaves the border point `from` in the direction of `exit`
 * and ends on `to`: the curve starts out along the baked line and turns towards the next point.
 */
function bendKnotsFrom(from: Point, to: Point, exit: Exit): Point[] {
	const reach = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
	const controlX = from[0] + exit.dx * reach * 0.5;
	const controlY = from[1] + exit.dy * reach * 0.5;
	return bendKnots.map((u): Point => {
		const own = (1 - u) * (1 - u);
		const mid = 2 * u * (1 - u);
		const far = u * u;
		return [
			own * from[0] + mid * controlX + far * to[0],
			own * from[1] + mid * controlY + far * to[1],
		];
	});
}

/** The points of a line that joins a baked line at its start or its end, with the knots of the bend. */
function bendAtExits(
	points: Point[],
	joined: { start?: Exit; end?: Exit },
): Point[] {
	let result = points;
	if (joined.start) {
		const [first, second] = result as [Point, Point];
		result = [
			first,
			...bendKnotsFrom(first, second, joined.start),
			...result.slice(1),
		];
	}
	if (joined.end) {
		const last = result[result.length - 1] as Point;
		const before = result[result.length - 2] as Point;
		result = [
			...result.slice(0, -1),
			...bendKnotsFrom(last, before, joined.end).reverse(),
			last,
		];
	}
	return result;
}

/** The points of every line of one kind after the moves, and the segments between them. */
/**
 * The cold lake sits by the Great river (biome-lantern.ts) and holds its water up to its lowest shore, so
 * the river keeps the plan's course within this many metres of it: routing it elsewhere could cut a shore.
 */
const lakeKeep = 2200;
function nearLake([x, y]: Point): boolean {
	return (
		(x - 2048) * (x - 2048) + (y - 13825) * (y - 13825) < lakeKeep * lakeKeep
	);
}

/** The ground rivers are routed over, set by coarse-field.ts (which owns the relief, and imports this file). */
let riverRelief: ((seed: number, x: number, y: number) => number) | undefined;
export function useRiverRelief(
	relief: (seed: number, x: number, y: number) => number,
) {
	riverRelief = relief;
}

/**
 * The control points of the Great river that a tributary may join, with the hash key their own moves use,
 * so that a tributary ending on one of them is moved to the very same place (no gap at the confluence).
 */
export type JoinTarget = { point: Point; key: number };
export const joinTargets: readonly JoinTarget[] = riverLines
	.slice(0, 2)
	.flatMap((line, lineNumber) =>
		line.map((point, at): JoinTarget => ({ point, key: lineNumber * 64 + at })),
	)
	.filter(({ point }) => fade(point[0], point[1]) >= 1);

/** A river line drawn from the seed, and the key of the Great river control point its last point is joined to, if any. */
export type SeededRiver = { line: Line; join?: number };
let seededRivers: ((seed: number) => SeededRiver[]) | undefined;
export function useSeededRivers(draw: (seed: number) => SeededRiver[]) {
	seededRivers = draw;
}
const joinKeys = new WeakMap<Line, number>();
function seededLines(seed: number): Line[] {
	const lines: Line[] = [];
	for (const { line, join } of seededRivers?.(seed) ?? []) {
		if (join !== undefined) joinKeys.set(line, join);
		lines.push(line);
	}
	return lines;
}

/** The routed course of each line, kept because roads are indexed twice (road reach and grade reach) from the same routes. */
const routedLines = new Map<string, Point[]>();

export function buildIndex(
	seed: number,
	lines: readonly Line[],
	firstLine: number,
	wander: number,
	reach: number,
	routed = false,
	road = false,
): Index {
	const list: number[] = [];
	// The ground of the routing lattice, asked for once per node whichever leg needs it.
	const lattices = new Map<number, number>();
	lines.forEach((line, lineNumber) => {
		const shifted = line.map(([x, y], point): Point => {
			// A road is shifted and routed everywhere, the start square included: it has no exception of its own.
			// The anchors of the plan's places (the ford, the towns) stay where the plan puts them: a road meets its town.
			const anchored = road && places.some((p) => p.x === x && p.y === y);
			const strength = anchored ? 0 : (road ? 1 : fade(x, y)) * shiftReach * 2;
			const joinKey = joinKeys.get(line);
			const key =
				joinKey !== undefined && point === line.length - 1
					? joinKey
					: (firstLine + lineNumber) * 64 + point;
			return [
				x + (hashUnit(seed, layerShift, key, 0) - 0.5) * strength,
				y + (hashUnit(seed, layerShift, key, 1) - 0.5) * strength,
			];
		});
		const joined = exits.get(line);
		const bent = joined ? bendAtExits(shifted, joined) : shifted;
		const relief = riverRelief;
		const ground = (column: number, row: number) => {
			const key = (column + 4096) * 8192 + (row + 4096);
			let value = lattices.get(key);
			if (value === undefined) {
				value = relief?.(seed, column * lattice, row * lattice) ?? 0;
				lattices.set(key, value);
			}
			return value;
		};
		// A river is routed round the hills between two control points away from the start square.
		const routeKey = `${seed}:${firstLine + lineNumber}:${road ? 1 : 0}`;
		const routedBefore = routed || road ? routedLines.get(routeKey) : undefined;
		const moved =
			routedBefore ??
			((routed || road) && relief
				? bent.flatMap((point, at): Point[] => {
						const next = bent[at + 1];
						return next &&
							(road ||
								(fade(point[0], point[1]) >= 1 &&
									fade(next[0], next[1]) >= 1)) &&
							!nearLake(point) &&
							!nearLake(next)
							? [point, ...routeRiver(point, next, ground, road)]
							: [point];
					})
				: bent);
		if (routed || road) {
			if (routedLines.size >= 64) routedLines.clear();
			routedLines.set(routeKey, moved);
		}
		// A road stops at the coast: the stretches over the sea are cut off (road-coast.ts).
		const courses =
			road && relief
				? cutAtCoast(moved, (x, y) => relief(seed, x, y) < seaLevel + 1)
				: [moved];
		for (const course of courses) {
			let previous = course[0] as Point;
			for (let point = 1; point < course.length; point++) {
				const [ax, ay] = course[point - 1] as Point;
				const [bx, by] = course[point] as Point;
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
							(road ? 1 : fade(x, y));
						x += (sway * dy) / run;
						y -= (sway * dx) / run;
					}
					list.push(previous[0], previous[1], x, y);
					previous = [x, y];
				}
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
const roadBedHalf = 4;

/** 1 at the line, falling to 0 at `reach` metres: a cubic step on the squared distance. */
export function falloff(distanceSquared: number, reach: number): number {
	return 1 - smoothstep(0, reach * reach, distanceSquared);
}

/** The road bed: full within `roadBedHalf` metres of a road, gone at three times that. */
export function roadBed(distanceSquared: number): number {
	const inner = roadBedHalf * roadBedHalf;
	return 1 - smoothstep(inner, inner * 9, distanceSquared);
}
