import { smoothstep } from "./biome-profile";
import { hashUnit } from "./hash";
import { seaLevel } from "./island";
import { valueNoise } from "./noise";
import { lattice, routeRiver } from "./river-route";
import { cutAtCoast } from "./road-coast";
import { coldLakeOf, placesOf } from "./seed-places";
import { type Point, planMaxX, planMinX, planMinY } from "./world-plan";

/**
 * The waterways and roads of the procedural Broad: the Great river, its tributary, the Long Road,
 * the north and south tracks and the Wanderhills trail of docs/design/broad-plan.md, as general
 * polylines (a line may bend back on itself, unlike the one-valued river the baked square had).
 *
 * The control points come from the plan. Each is moved by seeded noise (at most about 1 km), and
 * every course is cut into short pieces that sway sideways along its length (`sway`): rivers meander on two
 * scales, roads sway gently.
 * The start has no exception of its own (M-2201): its ground, rivers and roads are the common generator's. Only the exact
 * operations of the determinism kit are used (the square root is correctly rounded by IEEE 754).
 */

type Line = readonly Point[];

/**
 * The ford of the plan, where the Long Road crosses the Great river, in the plan frame. The Great river is
 * routed through it like any control point, but it is anchored, as a road is on its towns: the seed moves it
 * by at most `fordShift` metres along each axis (at most 85 m away, inside 150 m), never more.
 */
const fordX = 1030;
const fordY = 1030;
const fordShift = 60;
const layerFord = 44;

/** The ford of one seed: where the Great river is crossed, within 150 m of (1030, 1030). */
export function startFord(seed: number): { x: number; y: number } {
	return {
		x: fordX + (hashUnit(seed, layerFord, 0, 0) - 0.5) * 2 * fordShift,
		y: fordY + (hashUnit(seed, layerFord, 0, 1) - 0.5) * 2 * fordShift,
	};
}

// The Great river, from the north down to the ford: the two lines meet there, so the routing and the sway
// of each end on the ford itself.
const greatRiverNorth: Line = [
	[2048, 16384],
	[2555, 13302],
	[1034, 9206],
	[2048, 6164],
	[fordX, fordY],
];
// The Great river, from the ford down to the south.
const greatRiverSouth: Line = [
	[fordX, fordY],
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

const roadLines: readonly Line[] = [
	// The Long Road, one line from the west edge to the east edge of the plan, through the ford.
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

/** Where the plan puts a place a road leads to: the north track ends at the lantern town, the south one at the hideout. */
const lanternTown: Point = [3062, 12288];
const hideout: Point = [-1034, -11274];
const saltPost: Point = [14336, -2575];

/**
 * The roads of one seed (M-2245): the plan's roads, the places on them moved with their biome (seed-places.ts). The
 * Long Road and the Wanderhills trail cross the island and keep their course; the north and south tracks run from the
 * ford to the place each leads to, by way of a point halfway; the Long Road's salt post is reached by a spur from the
 * Long Road's nearest control point when it has moved. For the plan's own layout every place is where the plan has it
 * and the roads are the plan's.
 */
function roadLinesOf(seed: number): readonly Line[] {
	const at = (id: string, fallback: Point): Point => {
		const place = placesOf(seed).find((p) => p.id === id);
		return place ? [place.x, place.y] : fallback;
	};
	const ford: Point = [1030, 1030];
	const track = (plan: Line, to: Point): Line => {
		const end = plan.at(-1) as Point;
		if (end[0] === to[0] && end[1] === to[1]) return plan;
		return [ford, [(ford[0] + to[0]) / 2, (ford[1] + to[1]) / 2], to];
	};
	const [longRoad, north, south, trail] = roadLines as [Line, Line, Line, Line];
	const post = at("salt-post", saltPost);
	const lines: Line[] = [
		longRoad,
		track(north, at("lanternfell", lanternTown)),
		track(south, at("prisers-hideout", hideout)),
		trail,
	];
	if (post[0] !== saltPost[0] || post[1] !== saltPost[1]) {
		const gap = ([x, y]: Point) =>
			(x - post[0]) * (x - post[0]) + (y - post[1]) * (y - post[1]);
		let nearest = longRoad[0] as Point;
		for (const point of longRoad)
			if (gap(point) < gap(nearest)) nearest = point;
		lines.push([nearest, post]);
	}
	return lines;
}

/** How far the noise may move a control point, in metres. */
const shiftReach = 1000;
/** How far the inner points of a segment may wander sideways, per kind, in metres. */
const wanderRiver = 120;
const wanderRoad = 40;
/** The pieces a course is cut into before it sways, per kind, in metres. */
const riverStep = 80;
const roadStep = 50;
/** A river's slow swing and fine bend: largest sideways move and noise wavelength, in metres. */
const riverSwing = 600;
const riverSwingLength = 2000;
const riverBend = 110;
const riverBendLength = 300;
/**
 * The noise seldom strays far from its middle, so the amplitudes above are set high and the moves are capped:
 * the swing at a few hundred metres, the bend at 60 m and the road sway at 25 m.
 */
const riverSwingCap = 320;
const riverBendCap = 60;
const roadSwayCap = 25;
/** Distance from its source over which a river's meanders grow to full size, in metres. */
const riverGrowth = 6000;
/** A road's gentle sway, on top of its former wander. */
const roadSway = 50;
const roadSwayLength = 200;
/** Length over which the sway fades in at both ends of a course, per kind. */
const riverTaper = 1200;
const roadTaper = 300;

const layerShift = 40;
const layerWander = 41;
const layerSway = 42;
const layerBend = 43;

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

export type Waterways = {
	rivers: Index;
	roads: Index;
	wideRoads: Index;
};

const cache = new Map<number, Waterways>();

/** The waterways of one seed, built once and kept for the next calls (a pure function of the seed). */
export function waterways(seed: number): Waterways {
	const known = cache.get(seed);
	if (known) return known;
	const built: Waterways = {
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
			roadLinesOf(seed),
			riverLines.length,
			wanderRoad,
			roadReach,
			false,
			true,
		),
		wideRoads: buildIndex(
			seed,
			roadLinesOf(seed),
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

/**
 * The squared distance from a point to the nearest segment within `range` metres of it, or infinity: unlike
 * `nearest`, which only looks at the segments listed in the point's own grid cell, it reads every cell the
 * range covers, so it holds for a range wider than the reach the index was built with.
 */
export function nearestWithin(
	index: Index,
	x: number,
	y: number,
	range: number,
): number {
	let best = Number.POSITIVE_INFINITY;
	const seen = new Set<number>();
	const lastColumn = cellOf(x + range, planMinX);
	const lastRow = cellOf(y + range, planMinY);
	for (let row = cellOf(y - range, planMinY); row <= lastRow; row++)
		for (
			let column = cellOf(x - range, planMinX);
			column <= lastColumn;
			column++
		) {
			const list = index.cells[row * gridSide + column];
			if (!list) continue;
			for (let k = 0; k < list.length; k++) {
				const segment = list[k] as number;
				if (seen.has(segment)) continue;
				seen.add(segment);
				const distance = segmentDistanceSquared(
					index.segments,
					segment * 4,
					x,
					y,
				);
				if (distance < best) best = distance;
			}
		}
	return best <= range * range ? best : Number.POSITIVE_INFINITY;
}

/**
 * Fills `hit` with the nearest river segment within `range` metres of a point, read from every cell the range
 * covers (as `nearestWithin` does); false when no river comes that near. Exact within the range: the cell that
 * holds a segment's nearest point lists it.
 */
export function riverHitAround(
	waters: Waterways,
	x: number,
	y: number,
	range: number,
	hit: RoadHit,
): boolean {
	const index = waters.rivers;
	let best = Number.POSITIVE_INFINITY;
	const lastColumn = cellOf(x + range, planMinX);
	const lastRow = cellOf(y + range, planMinY);
	for (let row = cellOf(y - range, planMinY); row <= lastRow; row++)
		for (
			let column = cellOf(x - range, planMinX);
			column <= lastColumn;
			column++
		) {
			const list = index.cells[row * gridSide + column];
			if (!list) continue;
			for (let k = 0; k < list.length; k++) {
				const segment = list[k] as number;
				const distance = segmentDistanceSquared(
					index.segments,
					segment * 4,
					x,
					y,
				);
				if (distance < best) {
					best = distance;
					hit.segment = segment;
				}
			}
		}
	hit.distanceSquared = best;
	return best <= range * range;
}

function segmentDistanceSquared(
	segments: Float64Array,
	at: number,
	x: number,
	y: number,
): number {
	const ax = segments[at] as number;
	const ay = segments[at + 1] as number;
	const dx = (segments[at + 2] as number) - ax;
	const dy = (segments[at + 3] as number) - ay;
	const length = dx * dx + dy * dy;
	let t = length === 0 ? 0 : ((x - ax) * dx + (y - ay) * dy) / length;
	t = t < 0 ? 0 : Math.min(t, 1);
	const px = ax + t * dx - x;
	const py = ay + t * dy - y;
	return px * px + py * py;
}

function nearest(index: Index, x: number, y: number): number {
	const list =
		index.cells[cellOf(y, planMinY) * gridSide + cellOf(x, planMinX)];
	if (!list) return Number.POSITIVE_INFINITY;
	const segments = index.segments;
	let best = Number.POSITIVE_INFINITY;
	for (let k = 0; k < list.length; k++) {
		const distance = segmentDistanceSquared(
			segments,
			(list[k] as number) * 4,
			x,
			y,
		);
		if (distance < best) best = distance;
	}
	return best;
}

/** The points of every line of one kind after the moves, and the segments between them. */
/**
 * The cold lake sits by the Great river (biome-lantern.ts) and holds its water up to its lowest shore, so
 * the river keeps the plan's course within this many metres of it: routing it elsewhere could cut a shore.
 */
const lakeKeep = 2200;
function nearLake(seed: number, [x, y]: Point): boolean {
	const [lakeX, lakeY] = coldLakeOf(seed);
	return (
		(x - lakeX) * (x - lakeX) + (y - lakeY) * (y - lakeY) < lakeKeep * lakeKeep
	);
}

/** How strongly a river meanders by the cold lake: not at all within `lakeKeep`, fully 1 km further out. */
function lakeFade(seed: number, x: number, y: number): number {
	const [lakeX, lakeY] = coldLakeOf(seed);
	const distance = (x - lakeX) * (x - lakeX) + (y - lakeY) * (y - lakeY);
	return smoothstep(
		lakeKeep * lakeKeep,
		(lakeKeep + 1000) * (lakeKeep + 1000),
		distance,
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
	// The ford is anchored (`startFord`), so no tributary is joined to it.
	.filter(({ point }) => point[0] !== fordX || point[1] !== fordY);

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

function buildIndex(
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
			// The anchors of the plan's places (the ford, the towns) stay where the plan puts them: a road meets its town.
			// The Great river is anchored on the ford of the seed, the one control point it keeps.
			if (!road && routed && x === fordX && y === fordY) {
				const ford = startFord(seed);
				return [ford.x, ford.y];
			}
			const anchored =
				road && placesOf(seed).some((p) => p.x === x && p.y === y);
			const strength = anchored ? 0 : shiftReach * 2;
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
		const bent = shifted;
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
		// A river is routed round the hills between two control points.
		const routeKey = `${seed}:${firstLine + lineNumber}:${road ? 1 : 0}`;
		const routedBefore = routed || road ? routedLines.get(routeKey) : undefined;
		const moved =
			routedBefore ??
			((routed || road) && relief
				? bent.flatMap((point, at): Point[] => {
						const next = bent[at + 1];
						return next && !nearLake(seed, point) && !nearLake(seed, next)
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
		for (const course of courses)
			sway(list, course, seed, firstLine + lineNumber, wander, road);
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

/**
 * Cuts a course into short pieces and moves every inner point sideways, along the normal of the course there, by
 * noise read along the distance from its start, so the line bends between its routed points instead of being
 * pinned at each of them. A river swings slowly (`riverSwing` over `riverSwingLength`) and bends finely
 * (`riverBend` over `riverBendLength`), both growing downstream up to `riverGrowth` metres from its source; a
 * road keeps its former sway (`wander`, read over the plane) and gains a gentle one (`roadSway` over
 * `roadSwayLength`). Every move fades out at both ends of the course, so the joins, the mouths, the towns
 * and the start square stay where routing put them.
 */
function sway(
	list: number[],
	course: readonly Point[],
	seed: number,
	line: number,
	wander: number,
	road: boolean,
): void {
	const step = road ? roadStep : riverStep;
	const xs: number[] = [(course[0] as Point)[0]];
	const ys: number[] = [(course[0] as Point)[1]];
	const along: number[] = [0];
	for (let point = 1; point < course.length; point++) {
		const [ax, ay] = course[point - 1] as Point;
		const [bx, by] = course[point] as Point;
		const length = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
		const pieces = Math.max(1, Math.ceil(length / step));
		const base = along[along.length - 1] as number;
		for (let piece = 1; piece <= pieces; piece++) {
			xs.push(ax + ((bx - ax) * piece) / pieces);
			ys.push(ay + ((by - ay) * piece) / pieces);
			along.push(base + (length * piece) / pieces);
		}
	}
	const total = along[along.length - 1] as number;
	const taper = Math.min(road ? roadTaper : riverTaper, total / 2);
	let previousX = xs[0] as number;
	let previousY = ys[0] as number;
	for (let k = 1; k < xs.length; k++) {
		let x = xs[k] as number;
		let y = ys[k] as number;
		const s = along[k] as number;
		if (k < xs.length - 1 && taper > 0) {
			const tx = (xs[k + 1] as number) - (xs[k - 1] as number);
			const ty = (ys[k + 1] as number) - (ys[k - 1] as number);
			const run = Math.sqrt(tx * tx + ty * ty);
			const ends = smoothstep(0, taper, s) * smoothstep(0, taper, total - s);
			const offset = road
				? (valueNoise(seed, layerWander, x / 900, y / 900) - 0.5) * 2 * wander +
					cap(
						(valueNoise(seed, layerSway, s / roadSwayLength, line) - 0.5) *
							2 *
							roadSway,
						roadSwayCap,
					)
				: (cap(
						(valueNoise(seed, layerSway, s / riverSwingLength, line) - 0.5) *
							2 *
							riverSwing,
						riverSwingCap,
					) +
						cap(
							(valueNoise(seed, layerBend, s / riverBendLength, line) - 0.5) *
								2 *
								riverBend,
							riverBendCap,
						)) *
					(0.4 + 0.6 * smoothstep(0, riverGrowth, s)) *
					lakeFade(seed, x, y);
			if (run > 0) {
				x += (offset * ends * ty) / run;
				y -= (offset * ends * tx) / run;
			}
		}
		list.push(previousX, previousY, x, y);
		previousX = x;
		previousY = y;
	}
}

function cap(value: number, limit: number): number {
	return value > limit ? limit : value < -limit ? -limit : value;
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
