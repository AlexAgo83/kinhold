import type { CombatSnapshot } from "../sim/combat";
import type { CombatEvent } from "../sim/combat-types";
import type { Translator } from "../ui/catalogs/format-message";

export function combatNarration({ formatMessage }: Translator) {
	function name(fighter: CombatSnapshot["fighters"][number]) {
		return formatMessage("combatFighter", {
			weapon: formatMessage(fighter.weapon),
			id: String(fighter.id),
		});
	}
	return {
		name,
		event(event: CombatEvent, scene: CombatSnapshot) {
			const fighter = scene.fighters.find(({ id }) => id === event.target);
			if (!fighter) return "";
			const target = name(fighter);
			switch (event.type) {
				case "down":
					return formatMessage(`combatDown_${event.cause}`, { target });
				case "resolve": {
					const morale = formatMessage(`combatMorale_${event.morale}`);
					const cause = formatMessage(event.cause);
					return formatMessage("combatResolve", { target, morale, cause });
				}
				default: {
					const source = scene.fighters.find(({ id }) => id === event.actor);
					if (!source) return "";
					const actor = name(source);
					if (event.type !== "hit")
						return formatMessage(
							event.type === "miss" ? "combatMiss" : "combatBlock",
							{ actor, target },
						);
					return [
						formatMessage(event.impact, {
							actor,
							target,
							limb: formatMessage(event.limb),
							damage: formatMessage(event.damage),
							amount: String(event.amount),
						}),
						event.signature ? formatMessage(event.signature) : "",
						event.injury ? formatMessage(event.injury) : "",
					]
						.filter(Boolean)
						.join(" ");
				}
			}
		},
	};
}
