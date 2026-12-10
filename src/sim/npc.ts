import { startingCharacteristics } from "./characteristics";
import { drawPart, isDown, type Weapon, wound } from "./combat";
import {
	type BodyPart,
	type FieldProfile,
	isDead,
	maximumCondition,
} from "./field-character";
import type { slots } from "./inventory";
import { protection } from "./item-protection";
import type { Dog } from "./pack";
import type { MapPoint } from "./point";
import { seededRandom } from "./random";

/**
 * Raiders are characters as the company's members are: a profile (characteristics, body parts, wounds) and a set of
 * worn items, so one could later join the company. Both are drawn from a seed and a threat level, the same seed
 * always giving the same raider.
 */
export type ThreatLevel = 1 | 2 | 3;
type Slot = (typeof slots)[number];
export type NpcGear = { kind: string; slot: Slot };

/** Raiders grow harder as the days pass: level 1 the first days, 2 from day 4, 3 from day 8. */
export const threatLevel = (day: number): ThreatLevel =>
	day >= 8 ? 3 : day >= 4 ? 2 : 1;

/** What a raider may wear in each slot at each threat level, one choice drawn per slot; empty means nothing there. */
const kits: Record<
	ThreatLevel,
	readonly (readonly [Slot, readonly string[]])[]
> = {
	1: [
		["rightHand", ["knife", "knife", "sword"]],
		["under", ["shirt"]],
		["legs", ["braies"]],
		["feet", ["", "boots", "lacedBoots"]],
		["head", ["", "", "hood"]],
	],
	2: [
		["rightHand", ["knife", "sword"]],
		["under", ["shirt"]],
		["torso", ["", "gambeson"]],
		["legs", ["braies"]],
		["feet", ["boots", "lacedBoots", "ridingBoots"]],
		["head", ["", "hood", "helmet"]],
		["back", ["", "cloak"]],
	],
	3: [
		["rightHand", ["sword", "sword", "knife"]],
		["under", ["shirt"]],
		["torso", ["gambeson"]],
		["legs", ["braies"]],
		["feet", ["boots", "ridingBoots"]],
		["head", ["helmet", "kettleHelmet", "hood"]],
		["hands", ["", "gloves"]],
	],
};

const origins = ["thistlewake", "gleaner", "ferryman"] as const;
const trades = ["scout", "herbalist", "carpenter", "hunter"] as const;

/** A raider's character, gear and what follows from them: its weapon, armour, and Mêlée and Parade for the pack. */
export function npcRaider(seed: number, threat: ThreatLevel) {
	const random = seededRandom(seed);
	const pick = <T>(choices: readonly T[]) =>
		choices[Math.floor(random() * choices.length)] as T;
	const draw = (low: number, spread: number) =>
		low + Math.floor(random() * (spread + 1));
	const stats = startingCharacteristics(pick(origins), pick(trades));
	stats.strength.level = draw(8 + threat, 2);
	stats.toughness.level = draw(8 + threat, 2);
	stats.melee.level = draw(5 + threat, 2);
	stats.parry.level = draw(2 + threat, 2);
	const health = {
		head: maximumCondition,
		torso: maximumCondition,
		belly: maximumCondition,
		leftArm: maximumCondition,
		rightArm: maximumCondition,
		leftLeg: maximumCondition,
		rightLeg: maximumCondition,
	} satisfies Record<BodyPart, number>;
	const profile: FieldProfile = {
		age: draw(18, 30),
		origin: pick(origins),
		trade: pick(trades),
		health,
		wounds: [],
		needs: { hunger: 80, fatigue: 20, morale: 60 },
		stats,
	};
	const gear: NpcGear[] = kits[threat].flatMap(([slot, choices]) => {
		const kind = pick(choices);
		return kind ? [{ kind, slot }] : [];
	});
	const held = gear.find(({ slot }) => slot === "rightHand")?.kind;
	const weapon: Weapon = held === "sword" ? "sword" : "knife";
	return {
		profile,
		gear,
		weapon,
		armor: protection(gear.map(({ kind }) => kind)),
		melee: stats.melee.level,
		parry: stats.parry.level,
	};
}

/** What a hostile needs to be hurt as a character: its profile, worn armour, and the pack's health and legs. */
type Wounded = {
	profile?: FieldProfile;
	armor?: Partial<Record<BodyPart, number>>;
	health: number;
	legs?: number;
};

/** A hostile's Force: a raider's own, ordinary (10) for a dog. */
export const strength = (hostile: { profile?: FieldProfile }) =>
	hostile.profile?.stats.strength.level ?? 10;

/** The health the pack reads for a character: what is left of its weakest vital part, the one it dies of. */
const vitalHealth = ({ health }: FieldProfile) =>
	Math.min(health.head, health.torso, health.belly);

/**
 * A blow on a hostile built as a character: it lands on a body part, the gear worn there takes its share off, and the
 * part is wounded as a member's would be. Its health becomes its weakest vital part, a leg blow slows its flight,
 * and it is out of the fight when it falls or dies by the members' rules. A hostile without a profile (a dog, or a
 * raider from an older save) loses the damage from its health instead. Returns the points it lost and whether it is out.
 */
export function hurtHostile(
	hostile: Wounded,
	damage: number,
	weapon: Weapon,
	random: () => number,
	hour: number,
) {
	const { profile } = hostile;
	if (!profile) {
		hostile.health -= damage;
		return { lost: damage, out: hostile.health <= 0 };
	}
	const part = drawPart(random(), weapon, random());
	const lost = Math.max(0, damage - (hostile.armor?.[part] ?? 0));
	const taken = lost
		? wound(profile, part, lost, weapon !== "fists", hour).lost
		: 0;
	if (part === "leftLeg" || part === "rightLeg")
		hostile.legs = (hostile.legs ?? 0) + taken;
	hostile.health = vitalHealth(profile);
	return {
		lost: taken,
		part,
		out: isDead(profile) || isDown(profile, taken) || hostile.health <= 0,
	};
}

/**
 * A band of raiders spread around a point: each a character drawn from its seed at the day's threat level, with
 * the weapon and armour of its gear. Its health is that of its weakest vital part.
 */
export const bandits = (centre: MapPoint, day: number, count = 3): Dog[] =>
	Array.from({ length: count }, (_, index) => {
		const seed = 8000 + day * 10 + index;
		const raider = npcRaider(seed, threatLevel(day));
		return {
			x: centre.x + (index - (count - 1) / 2) * 2.4,
			y: centre.y + (index % 2) * 1.8,
			heading: 0,
			health: vitalHealth(raider.profile),
			maxHealth: 100,
			state: "lurk",
			next: 0,
			prey: undefined,
			kind: "bandit",
			seed,
			...raider,
		};
	});
