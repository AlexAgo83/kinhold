import { startFord, waterways } from "./polylines";
import { startSite } from "./start-site";

/**
 * The water the start reads (M-2201): since the start square is gone, its river is the ordinary river nearest
 * the start site (start-site.ts), carved and filled as every river is (tile-field.ts). What the app's arrival,
 * loot and sound read of it comes from here: the nearest point of any river to a spot, and a deep point.
 */
export { startFord };

/** How far along a river from the point nearest the site its deep point lies, in metres: past a shallow bank. */
const deepAlong = 90;

/** The nearest point of any river of a seed to (x, y), its distance in metres and the segment it lies on. */
export function nearestRiverPoint(
	seed: number,
	x: number,
	y: number,
): { x: number; y: number; distance: number; segment: number } {
	const segments = waterways(seed).rivers.segments;
	let best = Number.POSITIVE_INFINITY;
	let bestX = x;
	let bestY = y;
	let bestSegment = -1;
	for (let at = 0; at < segments.length; at += 4) {
		const ax = segments[at] as number;
		const ay = segments[at + 1] as number;
		const dx = (segments[at + 2] as number) - ax;
		const dy = (segments[at + 3] as number) - ay;
		const length = dx * dx + dy * dy;
		let t = length === 0 ? 0 : ((x - ax) * dx + (y - ay) * dy) / length;
		t = t < 0 ? 0 : Math.min(t, 1);
		const px = ax + t * dx;
		const py = ay + t * dy;
		const distance = (px - x) * (px - x) + (py - y) * (py - y);
		if (distance < best) {
			best = distance;
			bestX = px;
			bestY = py;
			bestSegment = at / 4;
		}
	}
	return {
		x: bestX,
		y: bestY,
		distance: Math.sqrt(best),
		segment: bestSegment,
	};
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
