import { active } from "./combat-movement.ts";
import { injury, range } from "./combat-rules.ts";
import type { CombatHealth, FieldAid, Fighter, Leg } from "./combat-types.ts";

function brokenLeg(health: CombatHealth): Leg | undefined {
	return (["leftLeg", "rightLeg"] as const).find(
		(leg) =>
			injury(health.wounds[leg]) === "broken" &&
			!health.splinted?.includes(leg),
	);
}

export function fieldAidOptions(health: CombatHealth): FieldAid[] {
	const options: FieldAid[] = [];
	if (health.bleeding > 0) options.push("bandage");
	if (brokenLeg(health)) options.push("splint");
	return options;
}

export function applyFieldAid(kind: FieldAid, health: CombatHealth) {
	if (kind === "bandage") {
		if (!health.bleeding) return false;
		health.bleeding = 0;
	} else {
		const leg = brokenLeg(health);
		if (!leg) return false;
		health.splinted = [...(health.splinted ?? []), leg];
	}
	return true;
}

export function canGiveAid(helper: Fighter, patient: Fighter) {
	return (
		active(helper) &&
		helper.side === patient.side &&
		patient.morale !== "yield" &&
		range(helper, patient) <= 1
	);
}
