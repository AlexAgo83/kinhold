import { smoothstep } from "./biome-profile";
import { hashUnit } from "./hash";
import { valueNoise } from "./noise";
import {
	anyCell,
	buildIndex,
	type Index,
	nearest,
	riverExits,
	riverReach,
} from "./polylines";
import type { Point } from "./world-plan";

/**
 * The Great river across the start square when the square is generated (the startProfile switch of
 * tile-field.ts, M-2033 part B): it enters on the fixed south exit, crosses the ford near the centre of
 * the square and leaves on the fixed north exit, the very points where the generated river outside the
 * square begins and ends. Each half leaves its exit along the exit's own direction, bends towards the
 * ford and wanders sideways in between; the wander fades to nothing at both exits and at the ford, so
 * the line meets the outer river without a kink and the ford stays where it is put.
 */

/** The ford the start area is built around, in the plan frame (the centre of the baked square). */
const fordX = 1030;
const fordY = 1030;
/** How far the seed may move the ford along each axis, in metres: at most 85 m away, inside 150 m. */
const fordShift = 60;
/** How far the river may wander sideways from its two bends, and over what length, in metres. */
const wander = 140;
const wanderLength = 600;
/** The length of the segments the line is cut into, in metres. */
const step = 96;
/** How far the valley the river opens in the hills reaches, in metres: its floor, then its outer edge. */
const valleyFloor = 40;
const valleyEdge = 320;

const layerFord = 44;
const layerWander = 45;
/** The line number the index hashes with, after the plan's own lines. */
const lineNumber = 32;

/** The ford of one seed: where the river is crossed, within 150 m of (1030, 1030). */
export function startFord(seed: number): { x: number; y: number } {
	return {
		x: fordX + (hashUnit(seed, layerFord, 0, 0) - 0.5) * 2 * fordShift,
		y: fordY + (hashUnit(seed, layerFord, 0, 1) - 0.5) * 2 * fordShift,
	};
}

/** The points of one half: from an exit, inward along its direction, then bending to the ford. */
function half(
	seed: number,
	exit: { x: number; y: number; dx: number; dy: number },
	ford: { x: number; y: number },
	which: number,
): Point[] {
	const reach = Math.max(Math.abs(ford.x - exit.x), Math.abs(ford.y - exit.y));
	// The exit direction points out of the square: the river comes in against it.
	const controlX = exit.x - exit.dx * reach * 0.5;
	const controlY = exit.y - exit.dy * reach * 0.5;
	const count = Math.max(2, Math.ceil((reach * 1.2) / step));
	const points: Point[] = [];
	for (let k = 0; k <= count; k++) {
		const u = k / count;
		const own = (1 - u) * (1 - u);
		const mid = 2 * u * (1 - u);
		const far = u * u;
		let x = own * exit.x + mid * controlX + far * ford.x;
		let y = own * exit.y + mid * controlY + far * ford.y;
		// The tangent of the curve, whose normal the wander follows.
		const tx = 2 * (1 - u) * (controlX - exit.x) + 2 * u * (ford.x - controlX);
		const ty = 2 * (1 - u) * (controlY - exit.y) + 2 * u * (ford.y - controlY);
		const length = Math.sqrt(tx * tx + ty * ty);
		if (length > 0) {
			// The square of 4u(1 - u): no wander and no turn of the heading at the exits and at the ford.
			const envelope = 4 * u * (1 - u);
			const sway =
				(valueNoise(seed, layerWander, (u * reach) / wanderLength, which * 7) -
					0.5) *
				2 *
				wander *
				envelope *
				envelope;
			x += (sway * ty) / length;
			y -= (sway * tx) / length;
		}
		points.push([x, y]);
	}
	return points;
}

/** The line indexed twice: within the carving reach for every 2 m sample, within the valley for the lattice. */
type StartRiver = { carve: Index; valley: Index };

const cache = new Map<number, StartRiver>();

function startRiver(seed: number): StartRiver {
	const known = cache.get(seed);
	if (known) return known;
	const ford = startFord(seed);
	const [south, north] = riverExits;
	const line = [
		...half(seed, south, ford, 0),
		...half(seed, north, ford, 1).reverse().slice(1),
	];
	// No wander of its own (0): the index only cuts the line into its segments.
	const built = {
		carve: buildIndex(seed, [line], lineNumber, 0, riverReach),
		valley: buildIndex(seed, [line], lineNumber, 0, valleyEdge),
	};
	if (cache.size >= 4) cache.delete(cache.keys().next().value as number);
	cache.set(seed, built);
	return built;
}

/**
 * The most hills a lattice point keeps (`startValley`) when a point within `spread` metres of it lies within
 * the river's carving reach: where every corner of a sample's lattice cell keeps more, the sample is beyond
 * that reach and need not search the river.
 */
export function carvingValley(spread: number): number {
	return smoothstep(valleyFloor, valleyEdge, riverReach + spread);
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
