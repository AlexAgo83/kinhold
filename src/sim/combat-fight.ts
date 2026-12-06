import {
	bleed,
	drawPart,
	fightPace,
	hitChance,
	isDown,
	type Stance,
	strikeDamage,
	strikeInterval,
	type Weapon,
	wholeness,
	wound,
} from "./combat";
import { type FieldProfile, isDead } from "./field-character";

export type Fighter = {
	profile: FieldProfile;
	weapon: Weapon;
	stance: Stance;
};

/** A hostile animal: one health pool, and the Mêlée and Parade it fights with. */
export type Beast = {
	health: number;
	maxHealth: number;
	melee: number;
	parry: number;
};

/** A ditchdog of the feral pack. */
export const ditchdog = (): Beast => ({
	health: 75,
	maxHealth: 75,
	melee: 6,
	parry: 3,
});

/** A ditchdog flees under this fraction of its health; the pack flees once this many are dead. */
const fleeFraction = 0.3;
const packBreaks = 2;
const tick = 0.1;

export type FightResult = {
	/** Seconds the fight lasted. */
	seconds: number;
	outcome: "pack-beaten" | "company-fallen" | "unfinished";
	/** Per member: fallen and dead flags, and the whole body left as a fraction. */
	members: { down: boolean; dead: boolean; whole: number }[];
	beasts: { dead: boolean; fled: boolean }[];
	/** How many wounds each member took. */
	wounds: number[];
};

/**
 * Runs a whole fight in one go, from a seeded random stream: members against a pack, all within reach,
 * each striking on their own cadence. Starts at `hour` of game time; ends when the pack is beaten, the
 * company has fallen, or `limit` seconds have passed.
 */
export function fight(
	random: () => number,
	members: Fighter[],
	beasts: Beast[],
	{ hour = 0, limit = 300 } = {},
) {
	const memberNext = members.map(
		({ weapon, profile }) =>
			random() * strikeInterval(weapon, fightPace(profile)),
	);
	const beastNext = beasts.map(() => random() * strikeInterval("bite"));
	const down = members.map(() => false);
	const fled = beasts.map(() => false);
	const before = members.map(({ profile }) => profile.wounds.length);
	const dead = (beast: Beast) => beast.health <= 0;
	const standing = (index: number) =>
		!down[index] && !isDead(members[index]?.profile as FieldProfile);
	const fighting = (index: number) =>
		standing(index) && members[index]?.stance !== "flee";
	const alive = (index: number) =>
		!dead(beasts[index] as Beast) && !fled[index];
	const done = () =>
		beasts.every((_, index) => !alive(index)) ||
		members.every((_, index) => !fighting(index));
	let at = 0;
	while (at < limit && !done()) {
		at += tick;
		members.forEach((member, index) => {
			if (!fighting(index) || at < (memberNext[index] ?? 0)) return;
			memberNext[index] =
				at + strikeInterval(member.weapon, fightPace(member.profile));
			const target = beasts.findIndex((_, other) => alive(other));
			const beast = beasts[target];
			if (!beast) return;
			if (random() < hitChance(member.profile.stats.melee.level, beast.parry))
				beast.health -= strikeDamage(
					member.weapon,
					member.profile.stats.strength.level,
				);
		});
		beasts.forEach((beast, index) => {
			if (!dead(beast) && beast.health < beast.maxHealth * fleeFraction)
				fled[index] = true;
		});
		if (beasts.filter(dead).length >= packBreaks)
			beasts.forEach((_, index) => {
				fled[index] = true;
			});
		beasts.forEach((beast, index) => {
			if (!alive(index) || at < (beastNext[index] ?? 0)) return;
			beastNext[index] = at + strikeInterval("bite");
			// The pack hunts the weakest standing member, and only then goes for one on the ground.
			const prey = (pool: number[]) =>
				pool.sort(
					(a, b) =>
						wholeness(members[a]?.profile as FieldProfile) -
						wholeness(members[b]?.profile as FieldProfile),
				)[0];
			const indices = members.map((_, other) => other);
			const target =
				prey(indices.filter(fighting)) ??
				prey(indices.filter((other) => !down[other] && standing(other)));
			const victim = target === undefined ? undefined : members[target];
			if (!victim || target === undefined) return;
			const holding = victim.stance === "hold";
			if (
				random() >=
				hitChance(beast.melee, victim.profile.stats.parry.level, holding)
			)
				return;
			const part = drawPart(random(), "bite", random());
			const hit = wound(
				victim.profile,
				part,
				strikeDamage("bite", 10),
				true,
				hour + at / 3600,
			);
			if (isDown(victim.profile, hit.lost)) down[target] = true;
		});
		for (const { profile } of members) bleed(profile, tick / 3600);
	}
	const result: FightResult = {
		seconds: Math.round(at * 10) / 10,
		outcome: beasts.every((_, index) => !alive(index))
			? "pack-beaten"
			: members.every((_, index) => !fighting(index))
				? "company-fallen"
				: "unfinished",
		members: members.map(({ profile }, index) => ({
			down: down[index] ?? false,
			dead: isDead(profile),
			whole: wholeness(profile),
		})),
		beasts: beasts.map((beast, index) => ({
			dead: dead(beast),
			fled: fled[index] ?? false,
		})),
		wounds: members.map(
			({ profile }, index) => profile.wounds.length - (before[index] ?? 0),
		),
	};
	return result;
}
