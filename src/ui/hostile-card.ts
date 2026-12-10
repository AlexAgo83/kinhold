import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";

/** What the left panel shows of a hostile the player looks at. */
export type InspectedHostile = {
	kind: "dog" | "bandit" | "deer";
	health: number;
	maxHealth: number;
	weapon: "fists" | "knife" | "sword" | "bite" | "none";
	state: "lurk" | "roam" | "chase" | "bite" | "flee" | "graze" | "alert";
	/** The name of the member it hunts, if it hunts one. */
	prey?: string;
};

const names = {
	dog: "dogName",
	bandit: "banditName",
	deer: "deerName",
} as const satisfies Record<InspectedHostile["kind"], PlainMessage>;
const weapons = {
	fists: "hostileFists",
	knife: "sheetKnife",
	sword: "sheetSword",
	bite: "hostileTeeth",
	none: "hostileNoWeapon",
} as const satisfies Record<InspectedHostile["weapon"], PlainMessage>;
const states = {
	lurk: "hostileLurking",
	roam: "hostileRoaming",
	chase: "hostileCharging",
	bite: "hostileStriking",
	flee: "hostileFleeing",
	graze: "hostileGrazing",
	alert: "hostileAlert",
} as const satisfies Record<InspectedHostile["state"], PlainMessage>;

/** A read-only sheet of a hostile, in place of the member card: it gives no order. */
export function hostileCard({ formatMessage }: Translator) {
	const root = element("section", "kf-base-chip kf-paper kf-hostile-card");
	root.setAttribute("aria-label", formatMessage("hostileSheet"));
	root.hidden = true;
	const title = element("strong");
	const health = element("meter", "kf-region-health");
	health.min = 0;
	health.low = 40;
	health.high = 80;
	health.optimum = 100;
	health.max = 100;
	health.setAttribute("aria-label", formatMessage("hudHealth"));
	const facts = element("dl", "kf-hostile-card__facts");
	const values = (
		["hostileWeapon", "hostileState", "hostileHunts"] as const
	).map((label) => {
		const value = element("dd");
		facts.append(element("dt", "", formatMessage(label)), value);
		return value;
	});
	const text = element("span", "kf-base-chip-text");
	text.append(title, health, facts);
	root.append(text);
	let shown = "";
	return {
		root,
		/** Shows the hostile, or hides the sheet when none is looked at. */
		update(hostile: InspectedHostile | undefined) {
			const label = JSON.stringify(hostile ?? "");
			if (label === shown) return;
			shown = label;
			root.hidden = !hostile;
			if (!hostile) return;
			root.dataset.kind = hostile.kind;
			title.textContent = formatMessage(names[hostile.kind]);
			health.value = Math.round(
				(100 * Math.max(0, hostile.health)) / hostile.maxHealth,
			);
			const [weapon, state, prey] = values;
			if (weapon) weapon.textContent = formatMessage(weapons[hostile.weapon]);
			if (state) state.textContent = formatMessage(states[hostile.state]);
			if (prey)
				prey.textContent = hostile.prey ?? formatMessage("hostileNobody");
		},
	};
}
