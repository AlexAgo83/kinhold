import { fieldItems } from "../../content/field-inventory";
import { slotTurn } from "../sim/bodies";
import type { Stance } from "../sim/combat";
import { type FieldProfile, maximumCondition } from "../sim/field-character";
import { gaitPace } from "../sim/field-orders";
import { REAL_PER_SIMULATION } from "../sim/game-clock";
import { carriedGrams, carryLimit, encumbrance } from "../sim/inventory";
import { type Dog, reach, runPace } from "../sim/pack";
import { fleePace } from "../sim/pack-flight";
import type { MapPoint } from "../sim/point";
import { gap, outside } from "./region-pack-support";

/** How far a runner makes for, away from the hostile nearest them, in metres. */
const runAway = 15;
/** Members leave hostiles farther than this alone, in metres. */
const sight = 25;
/** A member with either leg below this share of its condition stops chasing fleeing hostiles. */
const chaseLegs = 0.5;

/**
 * How fast a member on the attack runs after a fleeing hostile, in metres a game second: their gait's pace
 * with agility and load, as they walk; nothing with a leg below half, overloaded, or on another stance.
 */
export function chasePace(
	member:
		| {
				fieldCharacter: {
					save(): {
						profile: FieldProfile;
						inventory: Parameters<typeof carriedGrams>[0];
					};
					paceFactor(): number;
				};
				orders: { gait: keyof typeof gaitPace };
		  }
		| undefined,
	stance: Stance = "attack",
) {
	if (!member) return 0;
	const { profile, inventory } = member.fieldCharacter.save();
	const load = encumbrance(
		carriedGrams(inventory, fieldItems),
		carryLimit(profile.stats.strength.level),
	);
	const legs =
		Math.min(profile.health.leftLeg, profile.health.rightLeg) /
		maximumCondition;
	if (stance !== "attack" || load === "overloaded" || legs < chaseLegs)
		return 0;
	return (
		gaitPace[member.orders.gait] *
		REAL_PER_SIMULATION *
		member.fieldCharacter.paceFactor()
	);
}

/**
 * Where a hostile will be by the time a member at `pace` reaches it, at most a second ahead: a fleer or a
 * hunter keeps running along its heading, one biting stays put.
 */
function ahead(dog: Dog, from: MapPoint, pace: number): MapPoint {
	const time = Math.min(1, pace > 0 ? gap(dog, from) / pace : 1);
	const run = runPace(dog) * time;
	return {
		x: dog.x + Math.sin(dog.heading) * run,
		y: dog.y + Math.cos(dog.heading) * run,
	};
}

/**
 * Where each member makes for, every step of the fight. An attacker keeps one target, a hostile in sight
 * still fighting or a fleer it can outrun (faster at its `pace`), and goes on after it until it falls, runs
 * out of sight, gets away or the stance changes; only then does it take the nearest one. `targets` holds those
 * choices from one step to the next. It aims where the target will be (`ahead`). Members on one hostile take
 * places round it, as hunters do round a member: the first comes straight on, the next fan out from the first's
 * bearing, so two attackers never stop on one spot. A runner gets away from the nearest living hostile; nothing
 * for the others, or for those `out` of the fight.
 */
export function memberGoals(
	dogs: readonly Dog[],
	places: readonly (MapPoint | undefined)[],
	stances: readonly Stance[],
	out: (member: number) => boolean,
	pace: (member: number) => number = () => 0,
	targets = new Map<number, Dog>(),
) {
	const living = dogs.filter(
		({ state }) => state !== "dead" && state !== "gone" && state !== "flee",
	);
	const attackers = new Map<Dog, number>();
	const firstBearing = new Map<Dog, number>();
	return places.map((at, index): MapPoint | undefined => {
		if (!at || out(index) || stances[index] !== "attack") targets.delete(index);
		if (!at || out(index)) return undefined;
		if (stances[index] === "attack") {
			const fair = (dog: Dog) =>
				dogs.includes(dog) &&
				dog.state !== "dead" &&
				dog.state !== "gone" &&
				gap(dog, at) <= sight &&
				(dog.state !== "flee" || pace(index) > fleePace(dog));
			const kept = targets.get(index);
			const target =
				kept && fair(kept)
					? kept
					: dogs.reduce<Dog | undefined>(
							(best, dog) =>
								fair(dog) && (!best || gap(dog, at) < gap(best, at))
									? dog
									: best,
							undefined,
						);
			if (!target) {
				targets.delete(index);
				return undefined;
			}
			targets.set(index, target);
			// Close enough to strike: hold the place instead of steering to a slot round the target, unless another member
			// stands on it, who then makes for a place of their own.
			if (
				target.state !== "flee" &&
				gap(target, at) <= reach(target.kind !== "bandit") &&
				places.every(
					(other, other_index) =>
						other_index === index || !other || gap(other, at) >= 0.8,
				)
			)
				return undefined;
			const lead = ahead(target, at, pace(index));
			if (target.state === "flee") return lead;
			const rank = attackers.get(target) ?? 0;
			attackers.set(target, rank + 1);
			const own = Math.atan2(at.x - lead.x, at.y - lead.y);
			const bearing = (firstBearing.get(target) ?? own) + slotTurn(rank);
			if (!rank) firstBearing.set(target, own);
			const far = gap(lead, at) + 2;
			return outside(
				{ ...target, ...lead },
				{
					x: lead.x + Math.sin(bearing) * far,
					y: lead.y + Math.cos(bearing) * far,
				},
			);
		}
		const near = living.reduce<Dog | undefined>(
			(best, dog) => (!best || gap(dog, at) < gap(best, at) ? dog : best),
			undefined,
		);
		if (!near || gap(near, at) > sight || stances[index] !== "flee")
			return undefined;
		const length = gap(near, at) || 1;
		return {
			x: at.x + ((at.x - near.x) / length) * runAway,
			y: at.y + ((at.y - near.y) / length) * runAway,
		};
	});
}
