import { smoothstep } from "./biome-profile";
import { biomeWeightsAt, coarseHeightAt } from "./coarse-field";
import {
	anyCell,
	buildIndex,
	channelReach,
	type Index,
	nearest,
	riverReach,
	startCourse,
	startFord,
} from "./polylines";
import type { Point } from "./world-plan";

/**
 * The Great river across the start square (the startProfile switch of tile-field.ts): since M-2191 its course
 * is the ordinary routed and meandering river of polylines.ts (`startCourse`), from the north border through
 * the ford to the south border, with no exits or wander of its own. What is laid here is what the start
 * needs of it: the valley the hills open into, the shallow ford and a bed that only falls downstream.
 */

export { startFord };

/** How far the valley the river opens in the hills reaches, in metres: its floor, then its outer edge. */
const valleyFloor = 40;
const valleyEdge = 320;

/** The line number the index hashes with, after the plan's own lines. */
const lineNumber = 32;

/**
 * The line indexed twice: within the carving reach for every 2 m sample, within the valley for the lattice;
 * and the line itself, for its bed.
 */
type StartRiver = {
	carve: Index;
	valley: Index;
	line: Point[];
	/** The bed, set for the channel depth `bedFull`: another depth sets it again. */
	bed?: Bed;
	bedFull?: number;
};

/** The share of the channel's depth left at the ford, and how far its shallows reach, in metres. */
const fordDepth = 0.15;
const fordReach = 25;
const fordFade = 90;
/** The spacing of the points the bed is set at along the river, in metres. */
const bedStep = 16;

/** How deep the channel is cut at a point of the start river, from its full depth: shallow at the ford. */
export function startChannelDepth(
	seed: number,
	x: number,
	y: number,
	full: number,
) {
	const ford = startFord(seed);
	return (
		full *
		(fordDepth +
			(1 - fordDepth) *
				smoothstep(
					fordReach,
					fordFade,
					Math.sqrt((x - ford.x) ** 2 + (y - ford.y) ** 2),
				))
	);
}

/** The point of the river's line nearest its ford where the channel has its full depth: deep enough to swim. */
export function startDeepWater(seed: number): { x: number; y: number } {
	const ford = startFord(seed);
	let best = { x: ford.x, y: ford.y };
	let nearest = Number.POSITIVE_INFINITY;
	for (const [x, y] of startRiver(seed).line) {
		const distance = Math.sqrt((x - ford.x) ** 2 + (y - ford.y) ** 2);
		if (distance >= fordFade && distance < nearest) {
			nearest = distance;
			best = { x, y };
		}
	}
	return best;
}

/** The bed of the river along its line: points every `bedStep` metres and the bed height at each. */
type Bed = { x: Float64Array; y: Float64Array; height: Float64Array };

/**
 * The bed under the river across the start square, in metres, at the point of its line nearest (x, y): the
 * channel's depth below the coarse ground, fitted to fall all the way downstream. Cut along a line drawn
 * across the ground, the channel rose with the ground over every swell and held a pond behind it, and the
 * shallow ford dammed it (M-2035). The water runs from the higher exit to the lower one.
 */
export function startBedAt(
	seed: number,
	x: number,
	y: number,
	full: number,
): number {
	return startRiverNear(seed, x, y, full).bed;
}

/**
 * The point of the start river's line nearest (x, y): how far it is, in metres, at any distance (the
 * indexes stop at the valley's edge), and the bed there. What a new game's arrival reads of the river.
 */
export function startRiverNear(
	seed: number,
	x: number,
	y: number,
	full: number,
): { distance: number; bed: number; x: number; y: number } {
	const river = startRiver(seed);
	if (!river.bed || river.bedFull !== full) {
		river.bed = bedOf(seed, river.line, full);
		river.bedFull = full;
	}
	const { x: xs, y: ys, height } = river.bed;
	let best = Number.POSITIVE_INFINITY;
	let bed = 0;
	let nearX = x;
	let nearY = y;
	for (let k = 0; k + 1 < xs.length; k++) {
		const ax = xs[k] as number;
		const ay = ys[k] as number;
		const ex = (xs[k + 1] as number) - ax;
		const ey = (ys[k + 1] as number) - ay;
		const length = ex * ex + ey * ey;
		const t =
			length > 0
				? Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / length))
				: 0;
		const dx = x - ax - t * ex;
		const dy = y - ay - t * ey;
		const squared = dx * dx + dy * dy;
		if (squared < best) {
			best = squared;
			nearX = x - dx;
			nearY = y - dy;
			bed =
				(height[k] as number) +
				((height[k + 1] as number) - (height[k] as number)) * t;
		}
	}
	return { distance: Math.sqrt(best), bed, x: nearX, y: nearY };
}

function bedOf(seed: number, line: Point[], full: number): Bed {
	const xs: number[] = [];
	const ys: number[] = [];
	for (let k = 0; k + 1 < line.length; k++) {
		const [ax, ay] = line[k] as Point;
		const [bx, by] = line[k + 1] as Point;
		const pieces = Math.max(
			1,
			Math.ceil(Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) / bedStep),
		);
		for (let piece = 0; piece < pieces; piece++) {
			xs.push(ax + ((bx - ax) * piece) / pieces);
			ys.push(ay + ((by - ay) * piece) / pieces);
		}
	}
	const [lastX, lastY] = line[line.length - 1] as Point;
	xs.push(lastX);
	ys.push(lastY);
	const raw = xs.map((x, k) => {
		const y = ys[k] as number;
		return (
			coarseHeightAt(seed, x, y, biomeWeightsAt(seed, x, y)) -
			startChannelDepth(seed, x, y, full)
		);
	});
	// Downstream from the higher end the bed only falls, as near the ground as it can: the closest falling
	// profile (pool adjacent violators) cuts through a swell and fills the hollow behind it by as much, where
	// keeping only the lowest point upstream cut up to 8.5 m into the ground at the ford of seed 11.
	const down = (raw[0] as number) >= (raw[raw.length - 1] as number);
	const ordered = down ? raw : [...raw].reverse();
	const means: number[] = [];
	const counts: number[] = [];
	for (const value of ordered) {
		let mean = value;
		let count = 1;
		while (means.length && (means[means.length - 1] as number) < mean) {
			const before = counts.pop() as number;
			mean =
				((means.pop() as number) * before + mean * count) / (before + count);
			count += before;
		}
		means.push(mean);
		counts.push(count);
	}
	const fitted: number[] = [];
	means.forEach((mean, at) => {
		for (let k = 0; k < (counts[at] as number); k++) fitted.push(mean);
	});
	const height = Float64Array.from(down ? fitted : fitted.reverse());
	return { x: Float64Array.from(xs), y: Float64Array.from(ys), height };
}

const cache = new Map<number, StartRiver>();

function startRiver(seed: number): StartRiver {
	const known = cache.get(seed);
	if (known) return known;
	const line = [...startCourse(seed)];
	// No wander of its own (0): the index takes the line as it is.
	const built: StartRiver = {
		carve: buildIndex(seed, [line], lineNumber, 0, riverReach),
		valley: buildIndex(seed, [line], lineNumber, 0, valleyEdge),
		line,
	};
	if (cache.size >= 4) cache.delete(cache.keys().next().value as number);
	cache.set(seed, built);
	return built;
}

/**
 * The most hills a lattice point keeps (`startValley`) when a point within `spread` metres of it lies within
 * the reach of its channel (`channelReach`, 24 m: its cut, its water and its wet bed): where every corner of a sample's lattice cell keeps more, the sample is beyond
 * that reach and need not search the river.
 */
export function carvingValley(spread: number): number {
	return smoothstep(valleyFloor, valleyEdge, channelReach + spread);
}

/** The squared distance from a point to the river across the start square, or infinity beyond its carving reach. */
export function startRiverDistanceSquared(
	seed: number,
	x: number,
	y: number,
): number {
	return nearest(startRiver(seed).carve, x, y);
}

/** Whether the river across the start square comes within its valley's reach of the box. */
export function startRiverTouches(
	seed: number,
	minX: number,
	minY: number,
	maxX: number,
	maxY: number,
): boolean {
	return anyCell(startRiver(seed).valley, minX, minY, maxX, maxY);
}

/**
 * How much of the Thistlewake hills is left at a point, from 0 on the valley floor along the river to 1
 * beyond its edge: the hills open into a valley where the river runs instead of being cut by its channel.
 */
export function startValley(seed: number, x: number, y: number): number {
	const squared = nearest(startRiver(seed).valley, x, y);
	if (squared >= valleyEdge * valleyEdge) return 1;
	return smoothstep(valleyFloor, valleyEdge, Math.sqrt(squared));
}
