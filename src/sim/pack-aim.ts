import type { MapPoint } from "./point";

/**
 * Who fights whom in a group fight (docs/design/combat/targeting.md): an opponent chosen by distance and by the
 * attackers already on it, a threat table that pulls a fighter toward the enemy hurting it most, fixed places
 * round each target, and a queue for those with every opponent full. Used for hostiles (`src/sim/pack.ts`) and
 * members (`src/app/region-pack-goals.ts`) alike.
 */

/** Metres added to an opponent's distance for each attacker already on it. */
const loadCost = 4;
/** Metres an opponent counts nearer, once every opponent has an attacker, for all of its health lost. */
const woundBonus = 6;
/** Seconds a fighter reels after a blow (the view's stagger): it does not parry, and a wolf takes one attacker. */
// Kept under the quickest strike interval (0.8 s), as it was at 0.7 s against 1.2 s: a reeling fighter
// recovers before the next blow can land.
export const reelTime = 0.45;
const threatHalfLife = 3;
const switchRatio = 1.5;
const switchGap = 2;
/** How far outside strike reach a fighter with every opponent full waits, in metres. */
const waitRing = 2.5;

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** The damage each enemy (by index) has dealt a fighter, fading by half every three seconds. */
export type Threat = Record<number, number>;

export function fadeThreat(threat: Threat | undefined, dt: number) {
	if (!threat) return;
	const kept = 0.5 ** (dt / threatHalfLife);
	for (const key of Object.keys(threat)) {
		const value = (threat[Number(key)] ?? 0) * kept;
		if (value < 0.05) delete threat[Number(key)];
		else threat[Number(key)] = value;
	}
}

export function addThreat(threat: Threat, enemy: number, amount: number) {
	if (amount > 0) threat[enemy] = (threat[enemy] ?? 0) + amount;
}

/**
 * How many attackers a target takes at once: a wolf two, one while it strikes or reels; a man one, or two when
 * the attackers' side outnumbers the target's, so nobody stands idle.
 */
export const places = (wolf: boolean, busy = false, outnumbering = false) =>
	wolf ? (busy ? 1 : 2) : outnumbering ? 2 : 1;

/** An opponent as the choice sees it: where it is, the attackers on it, its cap, the share of health lost, how far the chooser sees it. */
export type Candidate = MapPoint & {
	load: number;
	cap: number;
	wound: number;
	range: number;
};

/**
 * The opponent an attacker at `from` takes: the cheapest by distance plus `loadCost` per attacker already on it,
 * among those in range with a free place. While some opponent has no attacker, only those are considered; after
 * that the most wounded draw the extra attackers. None when every opponent in range is full.
 */
export function choose(
	from: MapPoint,
	candidates: readonly (Candidate | undefined)[],
) {
	let fewest = Number.POSITIVE_INFINITY;
	for (const candidate of candidates)
		if (
			candidate &&
			candidate.load < candidate.cap &&
			gap(from, candidate) <= candidate.range
		)
			fewest = Math.min(fewest, candidate.load);
	if (fewest === Number.POSITIVE_INFINITY) return undefined;
	let best: number | undefined;
	let lowest = Number.POSITIVE_INFINITY;
	candidates.forEach((candidate, index) => {
		if (
			!candidate ||
			candidate.load >= candidate.cap ||
			gap(from, candidate) > candidate.range ||
			(fewest === 0 && candidate.load > 0)
		)
			return;
		const cost =
			gap(from, candidate) +
			loadCost * candidate.load -
			(fewest > 0 ? woundBonus * candidate.wound : 0);
		if (cost < lowest) {
			lowest = cost;
			best = index;
		}
	});
	return best;
}

/**
 * The enemy a fighter should turn to by threat, if any: the one that has hurt it most, once that is over 1.5
 * times the threat of its current target, at most every two seconds, and only one `open` to it.
 */
export function threatSwitch(
	current: number | undefined,
	threat: Threat | undefined,
	clock: number,
	switched: number | undefined,
	open: (enemy: number) => boolean,
) {
	if (!threat || (switched !== undefined && clock - switched < switchGap))
		return undefined;
	let top: number | undefined;
	for (const key of Object.keys(threat)) {
		const enemy = Number(key);
		if (
			open(enemy) &&
			(top === undefined || (threat[enemy] ?? 0) > (threat[top] ?? 0))
		)
			top = enemy;
	}
	if (top === undefined || top === current) return undefined;
	const held = current === undefined ? 0 : (threat[current] ?? 0);
	return (threat[top] ?? 0) > switchRatio * held ? top : undefined;
}

/** Places round a target, at fixed bearings: six round a man, eight round a wolf. */
export const ringPlaces = (wolf: boolean) => (wolf ? 8 : 6);

/** Where place `place` of `count` round a target lies, `radius` from it: the first due north (+y), then clockwise. */
export function placePoint(
	target: MapPoint,
	place: number,
	count: number,
	radius: number,
): MapPoint {
	const turn = (place * 2 * Math.PI) / count;
	return {
		x: target.x + Math.sin(turn) * radius,
		y: target.y + Math.cos(turn) * radius,
	};
}

/**
 * The place an attacker at `from` holds round a target: the one it already has while nobody else holds it,
 * otherwise the free one nearest to it (to that place, for one moving on from it). All taken: its own.
 */
export function claimPlace(
	target: MapPoint,
	from: MapPoint,
	taken: ReadonlySet<number>,
	count: number,
	radius: number,
	held?: number,
) {
	const own = held === undefined ? undefined : ((held % count) + count) % count;
	if (own !== undefined && !taken.has(own)) return own;
	const near =
		own === undefined ? from : placePoint(target, own, count, radius);
	let best: number | undefined;
	for (let place = 0; place < count; place++) {
		if (taken.has(place)) continue;
		if (
			best === undefined ||
			gap(near, placePoint(target, place, count, radius)) <
				gap(near, placePoint(target, best, count, radius))
		)
			best = place;
	}
	return best ?? own ?? 0;
}

/** How fast a waiter on the ring moves round it, in metres a second: it manoeuvres instead of standing. */
export const circleSpeed = 1.2;

/** The point `stride` metres round the wait ring from `from`, turning clockwise (1) or the other way (-1). */
export function circlePoint(
	opponent: MapPoint,
	from: MapPoint,
	reach: number,
	stride: number,
	turn: 1 | -1,
): MapPoint {
	const ring = reach + waitRing;
	const angle =
		Math.atan2(from.x - opponent.x, from.y - opponent.y) +
		(turn * stride) / ring;
	return {
		x: opponent.x + Math.sin(angle) * ring,
		y: opponent.y + Math.cos(angle) * ring,
	};
}

/** Where a fighter with every opponent full waits: on the ring outside `reach` of the opponent, on its own side, closing in from further off. */
export function waitPoint(
	opponent: MapPoint,
	from: MapPoint,
	reach: number,
): MapPoint {
	const length = gap(opponent, from);
	const ring = reach + waitRing;
	if (Math.abs(length - ring) < 0.2 || length < 1e-6) return from;
	return {
		x: opponent.x + ((from.x - opponent.x) / length) * ring,
		y: opponent.y + ((from.y - opponent.y) / length) * ring,
	};
}

/** Order in which fighters needing an opponent are served: the longest waiting first, then the nearest to one. */
export const servingOrder =
	(
		waiting: (index: number) => number | undefined,
		nearest: (index: number) => number,
	) =>
	(a: number, b: number) =>
		(waiting(a) ?? Number.POSITIVE_INFINITY) -
			(waiting(b) ?? Number.POSITIVE_INFINITY) || nearest(a) - nearest(b);

/**
 * The way from `at` to `goal` round the bodies in between (each with the gap `clear` its centre needs): the
 * nearest one the straight way would cross is passed on the side the walker already leans to, so a fighter
 * walks round a body instead of through it. The caller leaves out the target's own body.
 */
export function steer(
	at: MapPoint,
	goal: MapPoint,
	bodies: readonly (MapPoint & { clear: number })[],
): MapPoint {
	const length = gap(at, goal);
	if (length < 1e-6) return goal;
	const way = { x: (goal.x - at.x) / length, y: (goal.y - at.y) / length };
	let first:
		| { along: number; body: MapPoint & { clear: number }; side: number }
		| undefined;
	for (const body of bodies) {
		const along = (body.x - at.x) * way.x + (body.y - at.y) * way.y;
		const side = (body.x - at.x) * way.y - (body.y - at.y) * way.x;
		if (along <= 0 || along >= length || Math.abs(side) >= body.clear) continue;
		if (!first || along < first.along) first = { along, body, side };
	}
	if (!first) return goal;
	const turn = first.side > 0 ? -1 : 1;
	const reach = first.body.clear * 1.1;
	return {
		x: first.body.x + way.y * turn * reach,
		y: first.body.y - way.x * turn * reach,
	};
}
