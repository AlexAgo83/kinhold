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
 * every course is cut into short pieces that sway sideways along its length (`sway`): rivers meander on two
 * scales, roads sway gently.
 * Both moves fade to nothing next to the start square, whose own river wins there (start-river.ts), and
 * the lines are cut at its border on the exact points where the plan's lines cross it, so the tiles
 * on both sides of the border meet the same river and the same roads. Only the exact
 * operations of the determinism kit are used (the square root is correctly rounded by IEEE 754).
 */

type Line = readonly Point[];

/**
 * The ford the start area is built around, in the plan frame (the centre of the square the start was once
 * baked on). The Great river is routed through it like any control point, but it is anchored: the seed
 * moves it by at most `fordShift` metres along each axis (at most 85 m away, inside 150 m), never more.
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
	/** The Great river inside the start square, from the north border through the ford to the south border. */
	start: readonly Point[];
};

const cache = new Map<number, Waterways>();

/** The waterways of one seed, built once and kept for the next calls (a pure function of the seed). */
export function waterways(seed: number): Waterways {
	const known = cache.get(seed);
	if (known) return known;
	// The rivers' index fills the start course of the seed (`building`), which is then kept with it.
	building = [];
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
		start: building,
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

export function nearest(index: Index, x: number, y: number): number {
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

/** How strongly a river meanders by the cold lake: not at all within `lakeKeep`, fully 1 km further out. */
function lakeFade(x: number, y: number): number {
	const distance = (x - 2048) * (x - 2048) + (y - 13825) * (y - 13825);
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
			// The Great river is anchored on the ford of the seed, the one control point it keeps.
			if (!road && routed && x === fordX && y === fordY) {
				const ford = startFord(seed);
				return [ford.x, ford.y];
			}
			const anchored = road && places.some((p) => p.x === x && p.y === y);
			// A river's points keep the fade of the start square: the tributary still ends on its border.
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
		// A river is routed round the hills between two control points, the start square included.
		const routeKey = `${seed}:${firstLine + lineNumber}:${road ? 1 : 0}`;
		const routedBefore = routed || road ? routedLines.get(routeKey) : undefined;
		const moved =
			routedBefore ??
			((routed || road) && relief
				? bent.flatMap((point, at): Point[] => {
						const next = bent[at + 1];
						return next && !nearLake(point) && !nearLake(next)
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
		const from = list.length;
		for (const course of courses)
			sway(list, course, seed, firstLine + lineNumber, wander, road);
		// The Great river inside the start square is the start river's (start-river.ts): its valley, its ford and
		// its bed are laid there, so its segments leave this index and are kept apart, in order from the north.
		if (routed && firstLine + lineNumber < 2)
			list.splice(
				from,
				list.length - from,
				...splitAtSquare(list.slice(from), building),
			);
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
	// A wander of 0 indexes a line as it is (the start river's own indexes, start-river.ts).
	const taper =
		wander === 0 && !road
			? 0
			: Math.min(road ? roadTaper : riverTaper, total / 2);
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
					lakeFade(x, y);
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

/** The start course being filled while the rivers of a seed are indexed (`waterways`). */
let building: Point[] = [];

/**
 * The course of the Great river across the start square, from the north border through the ford to the
 * south border: the ordinary routed and meandering river, which the start river (start-river.ts) carves.
 */
export function startCourse(seed: number): readonly Point[] {
	return waterways(seed).start;
}

/**
 * Splits segments (four numbers each) at the border of the start square: the pieces outside are returned, the
 * pieces inside are appended to `inside` as a line. A segment crossing the border is cut on the very point
 * where it crosses, so the river outside and the start river meet there.
 */
function splitAtSquare(segments: number[], inside: Point[]): number[] {
	const outside: number[] = [];
	for (let k = 0; k < segments.length; k += 4) {
		const ax = segments[k] as number;
		const ay = segments[k + 1] as number;
		const bx = segments[k + 2] as number;
		const by = segments[k + 3] as number;
		const dx = bx - ax;
		const dy = by - ay;
		let enter = 0;
		let leave = 1;
		for (const [p, q] of [
			[-dx, ax - startSquareMin],
			[dx, startSquareMax - ax],
			[-dy, ay - startSquareMin],
			[dy, startSquareMax - ay],
		] as const) {
			if (p === 0) {
				if (q < 0) enter = 2;
			} else if (p < 0) enter = Math.max(enter, q / p);
			else leave = Math.min(leave, q / p);
		}
		if (enter >= leave) {
			outside.push(ax, ay, bx, by);
			continue;
		}
		const inX = enter > 0 ? ax + dx * enter : ax;
		const inY = enter > 0 ? ay + dy * enter : ay;
		const outX = leave < 1 ? ax + dx * leave : bx;
		const outY = leave < 1 ? ay + dy * leave : by;
		if (enter > 0) outside.push(ax, ay, inX, inY);
		const last = inside[inside.length - 1];
		if (!last || last[0] !== inX || last[1] !== inY) inside.push([inX, inY]);
		inside.push([outX, outY]);
		if (leave < 1) outside.push(outX, outY, bx, by);
	}
	return outside;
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
