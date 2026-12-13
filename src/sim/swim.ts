import type { MapPoint } from "./point";

/** Water deeper than this, in metres (about waist height), is swum rather than waded. */
const swimDepth = 1.1;
/** Whether water this deep is swum: shallower water is waded at the walking pace. */
export const swims = (depth: number) => depth > swimDepth;

/**
 * Metres a game second a body swims: a person at a slow breaststroke, a wolf a little faster, a deer, a strong
 * swimmer, faster still. Nobody runs in deep water: these hold whatever the gait or the chase.
 */
export function swimSpeed(body: { kind?: string }) {
	if (body.kind === "deer") return 1.4;
	if (body.kind === "bandit" || body.kind === "person") return 0.8;
	return 1.1;
}

/**
 * Holds a body that set out from `from` in deep water to its swimming speed: over `dt` seconds it covers at most
 * `speed * dt`, along the way it was going. A body on land, or one that moved less, is left where it is.
 */
export function holdToSwim(
	body: MapPoint,
	from: MapPoint,
	speed: number,
	dt: number,
) {
	const dx = body.x - from.x;
	const dy = body.y - from.y;
	const moved = Math.hypot(dx, dy);
	const most = speed * dt;
	if (moved <= most || moved === 0) return;
	body.x = from.x + (dx * most) / moved;
	body.y = from.y + (dy * most) / moved;
}

/**
 * Fatigue a swimmer gains an hour, on the needs' 0 to 100 scale: hard work even unladen, and what they carry, armour
 * and pack together, drags them down. Unladen it is ten an hour, a full load triples it, an overload holds at four
 * times. `weight` and `limit` are in grams, as `carriedGrams` and `carryLimit` give them.
 */
export function swimFatiguePerHour(weight: number, limit: number) {
	const load = limit > 0 ? Math.min(1.5, Math.max(0, weight / limit)) : 1.5;
	return 10 * (1 + 2 * load);
}
