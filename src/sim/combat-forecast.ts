import { active } from "./combat-movement.ts";
import {
	BREAK,
	damageAmount,
	flank,
	range,
	weaponRule,
} from "./combat-rules.ts";
import type { Fighter, Forecast, Side, Stance } from "./combat-types.ts";

export function combatForecast(
	side: Side,
	id: number,
	byId: ReadonlyMap<number, Fighter>,
	fighters: readonly Fighter[],
	winner: Side | "draw" | undefined,
	accuracy: (attacker: Fighter, target: Fighter) => number,
	guardBlock: (target: Fighter) => number,
	stance: Stance,
): Forecast | undefined {
	const target = byId.get(id);
	if (!target || target.side === side || !active(target) || winner) return;
	const attacker = fighters
		.filter(
			(fighter) =>
				fighter.side === side &&
				active(fighter) &&
				fighter.morale !== "breaking",
		)
		.sort((a, b) => range(a, target) - range(b, target))[0];
	if (!attacker) return;
	const limb = target.wounds.weaponArm < BREAK ? "weaponArm" : "offArm";
	const amount = damageAmount(
		weaponRule(attacker),
		target,
		limb,
		stance,
		"hit",
	);
	const remaining = BREAK - target.wounds[limb];
	return {
		chance:
			accuracy(attacker, target) -
			(flank(attacker, target) ? 0 : guardBlock(target)),
		strikes:
			amount > 0 && remaining > 0 ? Math.ceil(remaining / amount) : undefined,
		limb,
	};
}
