import { slotTurn } from "../sim/bodies";
import type { Stance } from "../sim/combat";
import type { Dog } from "../sim/pack";
import type { MapPoint } from "../sim/point";
import { gap, outside } from "./region-pack-support";

/** How far a runner makes for, away from the hostile nearest them, in metres. */
const runAway = 15;
/** Members leave hostiles farther than this alone, in metres. */
const sight = 25;

/**
 * Where each member makes for, once a second: an attacker closes on the nearest living hostile in sight, a
 * runner gets away from it; nothing for the others, or for those `out` of the fight. Members on one hostile
 * take places round it, as hunters do round a member: the first comes straight on, the next fan out from the
 * first's bearing, so two attackers never stop on one spot.
 */
export function memberGoals(
	dogs: readonly Dog[],
	places: readonly (MapPoint | undefined)[],
	stances: readonly Stance[],
	out: (member: number) => boolean,
) {
	const living = dogs.filter(
		({ state }) => state !== "dead" && state !== "gone" && state !== "flee",
	);
	const attackers = new Map<Dog, number>();
	const firstBearing = new Map<Dog, number>();
	return places.map((at, index): MapPoint | undefined => {
		if (!at || out(index)) return undefined;
		const near = living.reduce<Dog | undefined>(
			(best, dog) => (!best || gap(dog, at) < gap(best, at) ? dog : best),
			undefined,
		);
		if (!near || gap(near, at) > sight) return undefined;
		if (stances[index] === "attack") {
			const rank = attackers.get(near) ?? 0;
			attackers.set(near, rank + 1);
			const own = Math.atan2(at.x - near.x, at.y - near.y);
			const bearing = (firstBearing.get(near) ?? own) + slotTurn(rank);
			if (!rank) firstBearing.set(near, own);
			const far = gap(near, at) + 2;
			return outside(near, {
				x: near.x + Math.sin(bearing) * far,
				y: near.y + Math.cos(bearing) * far,
			});
		}
		if (stances[index] !== "flee") return undefined;
		const length = gap(near, at) || 1;
		return {
			x: at.x + ((at.x - near.x) / length) * runAway,
			y: at.y + ((at.y - near.y) / length) * runAway,
		};
	});
}
