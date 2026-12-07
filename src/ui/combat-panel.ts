import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { hudPanel } from "./region-hud-panels";

/** How a member fights: the same three words the simulation uses. */
export type CombatStance = "attack" | "hold" | "flee";

export type CombatState = {
	/** A fight is on: hostiles are hunting the company. */
	engaged: boolean;
	paused: boolean;
	/** The stance of the selected members, or undefined when they differ. */
	stance?: CombatStance;
};

const stances = [
	["attack", "combatAttack", "combatAttackKey"],
	["hold", "combatHold", "combatHoldKey"],
	["flee", "combatFlee", "combatFleeKey"],
] as const;

/** The banner and the stance row shown while a fight lasts. */
export function combatPanel(
	{ formatMessage }: Translator,
	actions: { stance(stance: CombatStance): void; resume(): void },
) {
	const root = hudPanel("kf-combat", "bottom");
	root.hidden = true;
	root.setAttribute("role", "group");
	root.setAttribute("aria-label", formatMessage("combatTitle"));
	const sentence = element("p", "kf-combat__text");
	sentence.setAttribute("role", "status");
	const resume = element("button", "kf-combat__resume");
	resume.type = "button";
	resume.append(
		element("span", "", formatMessage("combatResume")),
		element("kbd", "", formatMessage("combatResumeKey")),
	);
	resume.addEventListener("click", actions.resume);
	const row = element("div", "kf-combat__stances");
	const buttons = stances.map(([stance, label, key]) => {
		const button = element("button", "kf-combat__stance");
		button.type = "button";
		button.dataset.stance = stance;
		button.setAttribute("aria-keyshortcuts", formatMessage(key));
		button.append(
			element("span", "", formatMessage(label)),
			element("kbd", "", formatMessage(key)),
		);
		button.addEventListener("click", () => actions.stance(stance));
		return button;
	});
	row.append(...buttons);
	root.append(
		element("strong", "kf-combat__title", formatMessage("combatTitle")),
		sentence,
		resume,
		row,
	);
	let signature = "";
	return {
		root,
		update(state: CombatState) {
			const key = JSON.stringify(state);
			if (key === signature) return;
			signature = key;
			root.hidden = !state.engaged;
			root.dataset.paused = String(state.paused);
			sentence.textContent = formatMessage(
				state.paused ? "combatPaused" : "combatRunning",
			);
			resume.hidden = !state.paused;
			for (const button of buttons)
				button.setAttribute(
					"aria-pressed",
					String(button.dataset.stance === state.stance),
				);
		},
	};
}
