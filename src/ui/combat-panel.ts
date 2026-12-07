import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";

/** How a member fights: the same three words the simulation uses. */
export type CombatStance = "attack" | "hold" | "flee";

const stances = [
	["attack", "combatAttack", "combatAttackKey"],
	["hold", "combatHold", "combatHoldKey"],
	["flee", "combatFlee", "combatFleeKey"],
] as const;

/** The stance row beside the gait: Attaquer, Tenir, Fuir, with the one the chosen members share lit. */
export function combatPanel(
	{ formatMessage }: Translator,
	actions: { stance(stance: CombatStance): void },
) {
	const root = element("div", "kf-combat kf-paper");
	root.setAttribute("role", "group");
	root.setAttribute("aria-label", formatMessage("combatStanceLabel"));
	const label = element("span", "kf-combat__label");
	label.textContent = formatMessage("combatStanceLabel");
	const row = element("div", "kf-combat__stances");
	const buttons = stances.map(([stance, name, key]) => {
		const button = element("button", "kf-combat__stance");
		button.type = "button";
		button.dataset.stance = stance;
		button.setAttribute("aria-keyshortcuts", formatMessage(key));
		button.append(
			element("span", "", formatMessage(name)),
			element("kbd", "", formatMessage(key)),
		);
		button.addEventListener("click", () => actions.stance(stance));
		return button;
	});
	row.append(...buttons);
	root.append(label, row);
	let signature: string | undefined = "";
	return {
		root,
		/** `stance` is the one the chosen members share, or undefined when they differ. */
		update(stance?: CombatStance) {
			if (stance === signature) return;
			signature = stance;
			for (const button of buttons)
				button.setAttribute(
					"aria-pressed",
					String(button.dataset.stance === stance),
				);
		},
	};
}
