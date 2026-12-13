import { islandLand } from "./island";
import { chainSprings } from "./macro-relief";
import { fade, type JoinTarget, type SeededRiver } from "./polylines";
import type { Point } from "./world-plan";

/**
 * The tributaries of an island world (docs/design/world-map): one river per mountain chain of the seed,
 * from the highest point of the chain down to the Great river, or to the coast when no control point of the
 * Great river lies lower and nearer. The control points between are moved sideways towards the lowest
 * ground, so a river follows a valley; the router of river-route.ts then settles the lattice steps between
 * them. Only the exact operations of the determinism kit are used.
 */
/** Where the island is centred (island.ts) and the step along a ray when looking for its coast. */
const centreX = 6144;
const centreY = 0;
const coastStep = 250;
/** The distance between control points, how far one may be moved and how far it may differ from the one before. */
const leg = 2500;
const sideways = 1500;
const sidewaysStep = 250;
const sidewaysSwing = 750;
/** A river joins the Great river only if that is not much farther than the coast, and the land lower by this much. */
const joinFall = 15;
const coastPenalty = 1.3;
/** The cold lake of Lanternfell and how far a spring keeps from it. */
const lakeX = 2048;
const lakeY = 13825;
const lakeKeep = 3200;

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The point where a ray from the middle of the island through `from` leaves the land. */
function coastBeyond(seed: number, from: Point): Point {
	const dx = from[0] - centreX;
	const dy = from[1] - centreY;
	const length = Math.hypot(dx, dy) || 1;
	for (let step = 0; step < 100; step++) {
		const reach = step * coastStep;
		const x = from[0] + (dx / length) * reach;
		const y = from[1] + (dy / length) * reach;
		if (islandLand(seed, x, y) < 0.5) return [x, y];
	}
	return [from[0] + (dx / length) * 25000, from[1] + (dy / length) * 25000];
}

/** The control points from `from` to `end`, moved sideways towards the lowest ground. */
function course(
	ground: (x: number, y: number) => number,
	from: Point,
	end: Point,
): Point[] {
	const length = distance(from, end);
	const legs = Math.max(1, Math.ceil(length / leg));
	const ux = (end[0] - from[0]) / length;
	const uy = (end[1] - from[1]) / length;
	const points: Point[] = [from];
	let before = 0;
	for (let step = 1; step < legs; step++) {
		const along = step / legs;
		const px = from[0] + (end[0] - from[0]) * along;
		const py = from[1] + (end[1] - from[1]) * along;
		let best = before;
		let lowest = Number.POSITIVE_INFINITY;
		for (let offset = -sideways; offset <= sideways; offset += sidewaysStep) {
			if (Math.abs(offset - before) > sidewaysSwing) continue;
			const low = ground(px - uy * offset, py + ux * offset);
			// Lower ground wins; on a tie the nearer to the straight line does.
			if (
				low < lowest - 1e-9 ||
				(Math.abs(low - lowest) <= 1e-9 && Math.abs(offset) < Math.abs(best))
			) {
				lowest = low;
				best = offset;
			}
		}
		before = best;
		points.push([px - uy * best, py + ux * best]);
	}
	points.push(end);
	return points;
}

/**
 * Whether the ground never rises by more than a metre from one control point to the next, nor between them: each
 * stretch is sampled every quarter, since routing leads a river over the low ground between its control points and a
 * ridge there makes it climb to the next.
 */
function falls(
	points: readonly Point[],
	ground: (x: number, y: number) => number,
): boolean {
	let before = ground((points[0] as Point)[0], (points[0] as Point)[1]);
	for (let at = 1; at < points.length; at++) {
		const [ax, ay] = points[at - 1] as Point;
		const [bx, by] = points[at] as Point;
		for (let quarter = 1; quarter <= 4; quarter++) {
			const here = ground(
				ax + ((bx - ax) * quarter) / 4,
				ay + ((by - ay) * quarter) / 4,
			);
			if (here > before + 1) return false;
			before = here;
		}
	}
	return true;
}

/** The tributaries of one seed; `ground` is the height of the ground without any river in it. */
export function seededRivers(
	seed: number,
	ground: (x: number, y: number) => number,
	targets: readonly JoinTarget[],
): SeededRiver[] {
	const rivers: SeededRiver[] = [];
	for (const spring of chainSprings(seed)) {
		const from: Point = [spring.x, spring.y];
		if (islandLand(seed, from[0], from[1]) < 1 || fade(from[0], from[1]) < 1)
			continue;
		if (distance(from, [lakeX, lakeY]) < lakeKeep) continue;
		const height = ground(from[0], from[1]);
		let join: JoinTarget | undefined;
		for (const target of targets) {
			if (ground(target.point[0], target.point[1]) > height - joinFall)
				continue;
			if (!join || distance(from, target.point) < distance(from, join.point))
				join = target;
		}
		const coast = coastBeyond(seed, from);
		const toCoast = distance(from, coast);
		const nearJoin =
			join && distance(from, join.point) < toCoast * coastPenalty
				? join
				: undefined;
		// A river that would climb towards its mouth is not a river: the join is tried first, then the coast.
		for (const [end, key] of [
			[nearJoin?.point, nearJoin?.key],
			[coast, undefined],
		] as const) {
			if (!end) continue;
			const points = course(ground, from, end);
			if (!falls(points, ground)) continue;
			rivers.push({ line: points, join: key });
			break;
		}
	}
	return rivers;
}
