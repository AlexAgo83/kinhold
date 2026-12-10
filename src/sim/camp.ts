import type { MapPoint } from "./point";
import { seededRandom } from "./random";
import { raining } from "./weather";

// See docs/design/survival/camp.md. Times are game hours on the clock (one lasts a real minute at speed 1).
/** Wood a member must have gathered to light a fire. */
const woodNeeded = 2;
/** How long lighting takes: about five seconds at speed 1. */
const lightHours = 0.08;
/** How long a fire burns once lit. */
const burnHours = 4;
/** Metres from the fire within which a member feels it. */
const warmth = 4;
/** The share of tries that fail in the rain. */
const rainFailure = 0.6;
/** What an hour by a lit fire gives back on top of the rest: fatigue off, morale up. */
const fireRestPerHour = 6;
const fireMoralePerHour = 2;

/** A fire: where it is and when it caught. */
export type Fire = MapPoint & { litAt: number };
/** A fire being lit: where, and when the try is over. */
export type Lighting = MapPoint & { until: number };

/** Whether a member with this much gathered wood can light a fire. */
export const canLight = (wood: number) => wood >= woodNeeded;
export const fireWood = woodNeeded;

export const startLighting = (at: MapPoint, hours: number): Lighting => ({
	x: at.x,
	y: at.y,
	until: hours + lightHours,
});

/**
 * How a try at lighting stands at `hours`: still going, a fire, or failed. In the rain it fails on a share of tries,
 * drawn from the moment it ends, so the same try always ends the same way.
 */
export function finishLighting(
	lighting: Lighting,
	hours: number,
): "lighting" | "failed" | Fire {
	if (hours < lighting.until) return "lighting";
	const wet = raining(lighting.until);
	if (wet && seededRandom(Math.floor(lighting.until * 1000))() < rainFailure)
		return "failed";
	return { x: lighting.x, y: lighting.y, litAt: lighting.until };
}

/** Whether a fire still burns at `hours`. */
export const burning = (fire: Fire, hours: number) =>
	hours >= fire.litAt && hours < fire.litAt + burnHours;

/** Whether a member standing at `point` is warmed by the fire at `hours`. */
export const warmedBy = (
	fire: Fire | undefined,
	point: MapPoint,
	hours: number,
) =>
	fire !== undefined &&
	burning(fire, hours) &&
	Math.hypot(point.x - fire.x, point.y - fire.y) <= warmth;

/** What `hours` by a lit fire give a member: fatigue taken off and morale added. */
export const fireComfort = (hours: number) => ({
	fatigue: hours * fireRestPerHour,
	morale: hours * fireMoralePerHour,
});
