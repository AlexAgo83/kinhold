import {
	type RoadHit,
	riverHitAround,
	startFord,
	waterways,
} from "./polylines";
import { startSite } from "./start-site";

/**
 * The water the start reads (M-2201): since the start square is gone, its river is the ordinary river nearest
 * the start site (start-site.ts), carved and filled as every river is (tile-field.ts). What the app's arrival,
 * loot and sound read of it comes from here: the nearest point of any river to a spot, and a deep point.
 */
export { startFord };

/** How far along a river from the point nearest the site its deep point lies, in metres: past a shallow bank. */
const deepAlong = 90;

/** The ranges the nearest river is looked for in, in metres, before every segment is read. */
const ranges = [128, 512, 2048, 8192];
const around: RoadHit = { segment: -1, t: 0, distanceSquared: 0 };

/**
 * The nearest point of any river of a seed to (x, y), its distance in metres and the segment it lies on. Read
 * through the rivers' grid in widening ranges (M-2213): the app asks it for every plant and every frame, and a
 * scan of all the segments cost the frame about 24 ms.
 */
export function nearestRiverPoint(
	seed: number,
	x: number,
	y: number,
): { x: number; y: number; distance: number; segment: number } {
	const waters = waterways(seed);
	const segments = waters.rivers.segments;
	let found = -1;
	for (const range of ranges)
		if (riverHitAround(waters, x, y, range, around)) {
			found = around.segment;
			break;
		}
	if (found < 0) {
		let best = Number.POSITIVE_INFINITY;
		for (let at = 0; at < segments.length; at += 4) {
			const distance = pointOn(segments, at, x, y);
			if (distance < best) {
				best = distance;
				found = at / 4;
			}
		}
	}
	if (found < 0)
		return { x, y, distance: Number.POSITIVE_INFINITY, segment: -1 };
	const distance = pointOn(segments, found * 4, x, y);
	return {
		x: point.x,
		y: point.y,
		distance: Math.sqrt(distance),
		segment: found,
	};
}

/** The nearest point of a segment to (x, y), left in `point`; returns its squared distance. */
const point = { x: 0, y: 0 };
function pointOn(segments: Float64Array, at: number, x: number, y: number) {
	const ax = segments[at] as number;
	const ay = segments[at + 1] as number;
	const dx = (segments[at + 2] as number) - ax;
	const dy = (segments[at + 3] as number) - ay;
	const length = dx * dx + dy * dy;
	let t = length === 0 ? 0 : ((x - ax) * dx + (y - ay) * dy) / length;
	t = t < 0 ? 0 : Math.min(t, 1);
	point.x = ax + t * dx;
	point.y = ay + t * dy;
	return (point.x - x) * (point.x - x) + (point.y - y) * (point.y - y);
}

/**
 * The distance from (x, y) to the nearest river, exact up to `range` metres and `range` beyond: one read of the
 * rivers' grid, about 0.4 microseconds where the exact distance costs 12 (M-2213). What the ground, the plants
 * and the banks read for every vertex and every plant.
 */
export function riverDistanceWithin(
	seed: number,
	x: number,
	y: number,
	range: number,
): number {
	return riverHitAround(waterways(seed), x, y, range, around)
		? Math.sqrt(around.distanceSquared)
		: range;
}

/**
 * A point of deep water by the start: on the river nearest the start site, `deepAlong` metres down its line
 * from the point nearest the site (or the end of the line, if it is nearer).
 */
export function startDeepWater(seed: number): { x: number; y: number } {
	const site = startSite(seed);
	const near = nearestRiverPoint(seed, site.x, site.y);
	const segments = waterways(seed).rivers.segments;
	let x = near.x;
	let y = near.y;
	let left = deepAlong;
	for (let at = near.segment * 4; at < segments.length && left > 0; at += 4) {
		// A line ends where the next segment does not start on this one's end.
		if (at > near.segment * 4 && (segments[at] !== x || segments[at + 1] !== y))
			break;
		const bx = segments[at + 2] as number;
		const by = segments[at + 3] as number;
		const run = Math.sqrt((bx - x) * (bx - x) + (by - y) * (by - y));
		if (run >= left) {
			x += ((bx - x) * left) / run;
			y += ((by - y) * left) / run;
			left = 0;
		} else {
			x = bx;
			y = by;
			left -= run;
		}
	}
	return { x, y };
}
