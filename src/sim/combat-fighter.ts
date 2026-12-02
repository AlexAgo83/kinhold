import { BREAK, injury } from "./combat-rules.ts";
import type {
	CombatHealth,
	Damage,
	DownCause,
	Fighter,
	FighterSetup,
	Limb,
	Resolve,
	Signature,
} from "./combat-types.ts";

export function resolveBand(value: number): Resolve {
	if (value <= 15) return "rout";
	if (value <= 34) return "breaking";
	if (value <= 59) return "shaken";
	return "steady";
}

export function createFighter(
	entry: FighterSetup,
	previous?: CombatHealth,
): Fighter {
	return {
		...entry,
		facing: { x: entry.side === "company" ? 1 : -1, y: 0 },
		phase: "idle",
		until: 0,
		target: undefined,
		wounds: previous
			? { ...previous.wounds }
			: {
					head: 0,
					torso: 0,
					weaponArm: 0,
					offArm: 0,
					leftLeg: 0,
					rightLeg: 0,
				},
		bleeding: previous?.bleeding ?? 0,
		bloodLoss: previous?.bloodLoss ?? 0,
		splinted: previous?.splinted,
		hand: previous?.hand,
		ammunition: entry.weapon === "sling" ? 5 : 0,
		disarmed: Boolean(
			previous?.hand || (previous && previous.wounds.weaponArm >= BREAK),
		),
		morale: resolveBand(entry.resolve),
	};
}

export function downCause(fighter: Fighter): DownCause | undefined {
	if (fighter.wounds.head >= BREAK) return "headBlow";
	if (fighter.wounds.torso >= 95) return "torsoTrauma";
	if ((fighter.bloodLoss ?? 0) >= 85) return "bloodLoss";
}

export function loseBlood(fighter: Fighter, tick: number) {
	if (!fighter.bleeding || tick % 10 !== 0) return false;
	fighter.bloodLoss = (fighter.bloodLoss ?? 0) + 1;
	return fighter.bloodLoss >= 85;
}

export function applyHitEffects(
	target: Fighter,
	limb: Limb,
	damage: Damage,
	signature: Signature | undefined,
	amount: number,
) {
	const severity = injury(target.wounds[limb]);
	if (signature === "hack") {
		target.bleeding += amount;
		target.bloodLoss = (target.bloodLoss ?? 0) + amount;
	}
	if (severity === "destroyed") {
		if (damage === "cut" && limb === "weaponArm") target.hand ??= "lostHand";
		target.splinted = target.splinted?.filter((leg) => leg !== limb);
	}
	if (target.wounds.weaponArm >= BREAK) target.disarmed = true;
}
