import { fieldItems } from "../../content/field-inventory";
import { slotTurn } from "../sim/bodies";
import type { Stance } from "../sim/combat";
import { type FieldProfile, maximumCondition } from "../sim/field-character";
import { gaitPace } from "../sim/field-orders";
import { REAL_PER_SIMULATION } from "../sim/game-clock";
import { carriedGrams, carryLimit, encumbrance } from "../sim/inventory";
import type { Dog } from "../sim/pack";
import { fleePace } from "../sim/pack-flight";
import type { MapPoint } from "../sim/point";
import { gap, outside } from "./region-pack-support";

/** How far a runner makes for, away from the hostile nearest them, in metres. */
const runAway = 15;
/** Members leave hostiles farther than this alone, in metres. */
const sight = 25;
/** An attacker gives up on a fleeing hostile once it is this far ahead, in metres. */
const chaseGap = 12;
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
 * Where each member makes for, once a second: an attacker closes on the nearest living hostile in sight, a
 * runner gets away from it; nothing for the others, or for those `out` of the fight. Members on one hostile
 * take places round it, as hunters do round a member: the first comes straight on, the next fan out from the
 * first's bearing, so two attackers never stop on one spot. An attacker also runs after a fleeing hostile it can
 * catch (faster at its `pace`, and less than `chaseGap` behind), aiming where the fleer will be in a second.
 */
export function memberGoals(
	dogs: readonly Dog[],
	places: readonly (MapPoint | undefined)[],
	stances: readonly Stance[],
	out: (member: number) => boolean,
	pace: (member: number) => number = () => 0,
) {
	const living = dogs.filter(
		({ state }) => state !== "dead" && state !== "gone" && state !== "flee",
	);
	const fleeing = dogs.filter(({ state }) => state === "flee");
	const attackers = new Map<Dog, number>();
	const firstBearing = new Map<Dog, number>();
	return places.map((at, index): MapPoint | undefined => {
		if (!at || out(index)) return undefined;
		const near = living.reduce<Dog | undefined>(
			(best, dog) => (!best || gap(dog, at) < gap(best, at) ? dog : best),
			undefined,
		);
		// A fleer this attacker can catch, unless a hostile still fighting stands nearer: run where it will be.
		const quarry = fleeing.reduce<Dog | undefined>(
			(best, dog) =>
				stances[index] === "attack" &&
				gap(dog, at) <= chaseGap &&
				pace(index) > fleePace(dog) &&
				(!best || gap(dog, at) < gap(best, at))
					? dog
					: best,
			undefined,
		);
		if (quarry && (!near || gap(quarry, at) < gap(near, at)))
			return {
				x: quarry.x + Math.sin(quarry.heading) * fleePace(quarry),
				y: quarry.y + Math.cos(quarry.heading) * fleePace(quarry),
			};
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
