import type {
	CombatPoint,
	Damage,
	Fighter,
	Impact,
	Injury,
	Limb,
	Signature,
	Stance,
	Weapon,
} from "./combat-types.ts";

type WeaponRule = {
	damage: Damage;
	power: number;
	reach: number;
	windUp: number;
	recover: number;
	signature?: Signature;
};

const weapons: Record<Weapon, WeaponRule> = {
	hatchet: {
		damage: "cut",
		power: 34,
		reach: 1,
		windUp: 10,
		recover: 7,
		signature: "hack",
	},
	cudgel: {
		damage: "blunt",
		power: 31,
		reach: 1,
		windUp: 12,
		recover: 6,
		signature: "crack",
	},
	spear: {
		damage: "pierce",
		power: 30,
		reach: 2,
		windUp: 14,
		recover: 9,
		signature: "hook",
	},
	sling: {
		damage: "blunt",
		power: 26,
		reach: 7,
		windUp: 17,
		recover: 21,
		signature: "aim",
	},
};

const unarmed: WeaponRule = {
	damage: "blunt",
	power: 12,
	reach: 1,
	windUp: 10,
	recover: 8,
};

const woodenHook: WeaponRule = { ...unarmed, damage: "pierce", power: 19 };

export function weaponRule(fighter: Fighter): WeaponRule {
	if (fighter.hand === "woodenHook") return woodenHook;
	if (
		fighter.disarmed ||
		(fighter.weapon === "sling" && fighter.ammunition === 0)
	)
		return unarmed;
	return weapons[fighter.weapon];
}

export const stances: Record<
	Stance,
	{ accuracy: number; block: number; power: number; spacing: number }
> = {
	aggressive: { accuracy: 3, block: 0, power: 5, spacing: 0 },
	hold: { accuracy: 0, block: 13, power: 0, spacing: 0 },
	guard: { accuracy: -4, block: 7, power: 0, spacing: 0 },
	skirmish: { accuracy: 0, block: 3, power: -2, spacing: 2 },
};

export function range(a: CombatPoint, b: CombatPoint): number {
	return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

export function flank(attacker: Fighter, target: Fighter): boolean {
	return (
		(attacker.x - target.x) * target.facing.x +
			(attacker.y - target.y) * target.facing.y <
		0
	);
}

export function chance(
	attacker: Fighter,
	target: Fighter,
	stance: Stance,
	elevation: number,
): number {
	return Math.max(
		20,
		Math.min(
			95,
			67 +
				attacker.skill -
				target.skill +
				stances[stance].accuracy +
				(flank(attacker, target) ? 16 : 0) +
				elevation * 24 -
				(attacker.morale === "shaken" ? 14 : 0),
		),
	);
}

const limbTable: readonly Limb[] = [
	"head",
	"torso",
	"torso",
	"torso",
	"weaponArm",
	"weaponArm",
	"offArm",
	"leftLeg",
	"rightLeg",
];

export function struckLimb(roll: number): Limb {
	return limbTable[roll % limbTable.length] ?? "torso";
}

export const BREAK = 48;

export function injury(value: number): Injury {
	if (value >= 95) return "destroyed";
	if (value >= BREAK) return "broken";
	if (value >= 18) return "bruised";
	return "sound";
}

export function damageAmount(
	rule: WeaponRule,
	target: Fighter,
	limb: Limb,
	stance: Stance,
	impact: Impact,
): number {
	const armour = target.armour?.[limb];
	let reduction = 0;
	if (armour?.damage === rule.damage) reduction = armour.reduction;
	if (rule.signature === "crack" && armour?.damage === "cut")
		reduction = Math.floor(armour.reduction / 2);
	const power = rule.power + stances[stance].power;
	const force =
		impact === "critical"
			? power * 2
			: impact === "glance"
				? Math.floor(power / 2)
				: power;
	const bruise = rule.signature === "crack" ? 6 : 0;
	return Math.max(0, force + bruise - reduction);
}
