import {
	drawPart,
	hitChance,
	isDown,
	strikeDamage,
	strikeInterval,
	wound,
} from "./combat";
import { parryBonus } from "./morale";
import { strength } from "./npc";
import type { Dog, PackEvent, Prey } from "./pack";
import { reelTime } from "./pack-aim";
import { armForce, dropsWeapon, legBroken } from "./wounds";

/** A hostile in reach of a member bites or swings at them, on its own cadence. */
export function bite(
	dog: Dog,
	index: number,
	prey: number,
	target: Prey,
	clock: number,
	random: () => number,
	hour: number,
	events: PackEvent[],
) {
	if (clock < dog.next) return;
	const weapon = dog.weapon ?? "bite";
	dog.next = clock + strikeInterval(weapon);
	dog.struckAt = clock;
	// A member reeling from a blow does not parry: the next blow lands at the attacker's full chance.
	const reeling = clock - (target.hitAt ?? Number.NEGATIVE_INFINITY) < reelTime;
	const holding = target.stance === "hold" && !reeling;
	const parry = reeling
		? 0
		: target.profile.stats.parry.level +
			parryBonus(target.profile.needs.morale);
	if (random() >= hitChance(dog.melee, parry, holding)) {
		events.push({ type: "bite", dog: index, member: prey, hit: false });
		return;
	}
	const part = drawPart(random(), weapon, random());
	const damage = Math.max(
		0,
		Math.round(
			strikeDamage(weapon, strength(dog)) *
				(dog.profile ? armForce(dog.profile) : 1),
		) - (target.armor?.[part] ?? 0),
	);
	if (damage === 0) {
		events.push({
			type: "bite",
			dog: index,
			member: prey,
			hit: true,
			part,
			lost: 0,
			absorbed: true,
		});
		return;
	}
	target.hitAt = clock;
	const hit = wound(target.profile, part, damage, true, hour);
	// A dead member is down too, or they would stand on with a vital part gone; so is one on a broken leg.
	target.down =
		target.down ||
		hit.dead ||
		isDown(target.profile, hit.lost) ||
		legBroken(target.profile);
	const dropped = dropsWeapon(target.profile, target.weapon, part, hit.lost);
	if (dropped) target.weapon = "fists";
	events.push({
		type: "bite",
		dog: index,
		member: prey,
		hit: true,
		part: hit.part,
		lost: hit.lost,
		bleeding: hit.bleeding,
		down: target.down,
		dead: hit.dead,
		dropped,
	});
}
