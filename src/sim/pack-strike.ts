import {
	fightPace,
	hitChance,
	shake,
	strikeDamage,
	strikeInterval,
} from "./combat";
import { strikeCadence, woundShake } from "./morale";
import { hurtHostile } from "./npc";
import type { Dog, PackEvent, Prey } from "./pack";
import { addThreat } from "./pack-aim";
import { onLegs } from "./pack-flight";
import { reeling } from "./pack-hunt";
import { nearestDog, standing } from "./pack-rules";
import type { MapPoint } from "./point";
import { armForce } from "./wounds";

/** One member's usual strike, including reach, cadence, accuracy and wounds. */
export function strikeMember(
	dogs: readonly Dog[],
	member: Prey,
	index: number,
	clock: number,
	random: () => number,
	hour: number,
	memberNext: number[],
	/** Whether a point is in deep water: nobody strikes from it or into it. */
	afloat: (point: MapPoint) => boolean = () => false,
): PackEvent | undefined {
	if (
		!standing(member) ||
		member.stance === "flee" ||
		clock < (memberNext[index] ?? 0)
	)
		return;
	const target = nearestDog(dogs, member, member.target);
	if (target === undefined) return;
	const dog = dogs[target] as Dog;
	if (afloat(member) || afloat(dog)) return;
	memberNext[index] =
		clock +
		strikeInterval(member.weapon, fightPace(member.profile)) *
			strikeCadence(member.profile.needs.morale);
	const chance = hitChance(
		member.profile.stats.melee.level,
		reeling(dog, clock) ? 0 : dog.parry,
	);
	const roll = random();
	const hit = roll < chance;
	let slain = false;
	if (hit) {
		const { lost, out } = hurtHostile(
			dog,
			Math.round(
				strikeDamage(member.weapon, member.profile.stats.strength.level) *
					armForce(member.profile),
			),
			member.weapon,
			random,
			hour,
		);
		slain = out;
		dog.hitAt = clock;
		dog.threat ??= {};
		addThreat(dog.threat, index, lost);
		if (dog.profile) shake(dog.profile, woundShake(lost));
		if (!dog.profile && onLegs(roll, chance, member.weapon))
			dog.legs = (dog.legs ?? 0) + lost;
	}
	if (slain) dog.state = "dead";
	return { type: "strike", member: index, dog: target, hit, slain };
}
