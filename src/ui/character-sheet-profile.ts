import type { PlainMessage, Translator } from "./catalogs/format-message";
import type { SheetProfile, SheetSlot } from "./character-sheet-model";
import { element } from "./dom";

export const statisticLabels = {
	strength: "sheetStrength",
	toughness: "sheetToughness",
	agility: "sheetAgility",
	perception: "sheetPerception",
	melee: "sheetMelee",
	ranged: "sheetRanged",
	parry: "sheetParry",
	stealth: "sheetStealth",
	medicine: "sheetMedicine",
	cooking: "sheetCooking",
	crafting: "sheetCrafting",
	building: "sheetBuilding",
	lockpicking: "sheetLockpicking",
	haggling: "sheetHaggling",
} as const;

export const familyLabels = {
	combat: "sheetCombat",
	survival: "sheetSurvival",
	work: "sheetWork",
	society: "sheetSociety",
} as const;
const practiceLabels: Partial<Record<string, PlainMessage>> = {
	hit: "sheetPracticeHit",
	lightFight: "sheetPracticeLightFight",
	aim: "sheetPracticeAim",
	parry: "sheetPracticeParry",
	sneak: "sheetPracticeSneak",
	treat: "sheetPracticeTreat",
	cook: "sheetPracticeCook",
	craft: "sheetPracticeCraft",
	build: "sheetPracticeBuild",
	pickLock: "sheetPracticePickLock",
	haggle: "sheetPracticeHaggle",
};
export const slotLabels = {
	head: "sheetSlotHead",
	under: "sheetSlotUnder",
	torso: "sheetSlotTorso",
	belt: "sheetSlotBelt",
	hands: "sheetSlotHands",
	rightHand: "sheetSlotRightHand",
	legs: "sheetSlotLegs",
	back: "sheetSlotBack",
	pack: "sheetSlotPack",
	tool: "sheetSlotTool",
	leftHand: "sheetSlotLeftHand",
	feet: "sheetSlotFeet",
} as const;
export const partLabels = {
	head: slotLabels.head,
	torso: slotLabels.torso,
	belly: "sheetPartBelly",
	leftArm: "sheetPartLeftArm",
	rightArm: "sheetPartRightArm",
	leftLeg: "sheetPartLeftLeg",
	rightLeg: "sheetPartRightLeg",
} as const;
export const needLabels = {
	hunger: "sheetHunger",
	fatigue: "sheetFatigue",
	morale: "sheetMorale",
} as const;
export const needWords = {
	sated: "sheetSated",
	hungry: "sheetHungry",
	rested: "sheetRested",
	tired: "sheetTired",
	confident: "sheetConfident",
	uneasy: "sheetUneasy",
} as const;

function gauge(label: string, value: number, max: number, word?: string) {
	const row = element("div", "kf-sheet-gauge");
	const track = element("div", "kf-sheet-track");
	track.setAttribute("role", "meter");
	track.setAttribute("aria-label", label);
	track.setAttribute("aria-valuenow", String(value));
	track.setAttribute("aria-valuemax", String(max));
	if (word) track.setAttribute("aria-valuetext", word);
	const fill = element("div", "kf-sheet-fill");
	fill.style.width = `${(100 * value) / max}%`;
	track.append(fill);
	row.append(element("span", "", label), track);
	return row;
}

/** Équipement, left half: the slots on both sides of the live figure, then the four attributes. */
export function sheetEquipment(
	t: Translator,
	profile: SheetProfile,
	slots: readonly SheetSlot[],
	slot: (key: SheetSlot) => HTMLButtonElement,
	stage: HTMLElement,
) {
	const msg = t.formatMessage;
	const root = element("section", "kf-sheet-equipment");
	const figure = element("div", "kf-sheet-figure");
	const left = element("div", "kf-sheet-slots");
	const right = element("div", "kf-sheet-slots");
	// The first six slots run down the left of the figure, the rest down the right.
	left.append(...slots.slice(0, 6).map(slot));
	right.append(...slots.slice(6).map(slot));
	figure.append(left, stage, right);
	root.append(figure);
	return root;
}

/** The four attributes as chips for the sheet's header. */
export function sheetAttributes(t: Translator, profile: SheetProfile) {
	const values = element("dl", "kf-sheet-attributes");
	for (const { statistic, level } of profile.attributes) {
		const pair = element("div");
		pair.append(
			element("dt", "", t.formatMessage(statisticLabels[statistic])),
			element("dd", "", String(level)),
		);
		values.append(pair);
	}
	return values;
}

/** Blessures: the live figure with its wound tags, the body's condition, each wounded part and the needs. */
export function sheetWounds(
	t: Translator,
	profile: SheetProfile,
	figure: HTMLElement,
	/** Treats the wound with the bandages, or else the herbs, in the backpack; absent when there are neither. */
	treat?: () => void,
	treatLabel: PlainMessage = "sheetTreat",
) {
	const msg = t.formatMessage;
	const root = element("section", "kf-sheet-condition");
	const card = (title: string, ...content: HTMLElement[]) => {
		const box = element("section", "kf-sheet-card");
		box.append(element("h2", "", title), ...content);
		return box;
	};
	const health = element("div", "kf-sheet-health");
	health.append(
		...profile.health.map(({ part, value, band }) => {
			const row = gauge(msg(partLabels[part]), value, profile.maxCondition);
			row.dataset.health = band;
			return row;
		}),
	);
	const cards = [card(msg("sheetBodyState"), health)];
	const hurt = element("div", "kf-sheet-wounds");
	for (const { part, value, band } of profile.health) {
		// Only a real wound gets a card; a bruised part stays in the body's condition.
		if (band === "healthy" || profile.wound?.part !== part) continue;
		const wound = element("article", "kf-sheet-wound");
		wound.dataset.health = band;
		const title = element("h3", "", msg(partLabels[part]));
		title.append(
			element(
				"span",
				"",
				msg("sheetPercent", {
					value: Math.round((100 * value) / profile.maxCondition),
				}),
			),
		);
		wound.append(title);
		if (profile.wound?.part === part) {
			const { days } = profile.wound;
			wound.append(
				element(
					"p",
					"",
					msg(days === 1 ? "sheetWoundOneDay" : "sheetWound", {
						part: msg(partLabels[part]),
						days,
					}),
				),
			);
			const button = element("button", "kf-btn", msg(treatLabel));
			button.type = "button";
			button.disabled = !treat;
			if (treat) button.addEventListener("click", treat);
			wound.append(button);
		}
		hurt.append(wound);
	}
	if (hurt.childElementCount) cards.push(hurt);
	const gauges = element("div", "kf-sheet-needs");
	gauges.append(
		...profile.needs.map(({ need, value, word }) => {
			const reading = msg(needWords[word]);
			const row = gauge(
				msg(needLabels[need]),
				value,
				profile.maxCondition,
				reading,
			);
			row.append(element("span", "", reading));
			return row;
		}),
	);
	cards.push(card(msg("sheetNeeds"), gauges));
	const details = element("div", "kf-sheet-conditions");
	details.append(...cards);
	root.append(figure, details);
	return root;
}

/** Compétences: the skill families and their gauges. */
export function sheetSkills(t: Translator, profile: SheetProfile) {
	const msg = t.formatMessage;
	const root = element("section", "kf-sheet-characteristics");
	for (const { family, skills } of profile.families) {
		const group = element("section", "kf-sheet-skills");
		group.append(element("h3", "", msg(familyLabels[family])));
		for (const progress of skills) {
			const label = statisticLabels[progress.statistic];
			const row = gauge(msg(label), progress.level, profile.maxLevel);
			const effect = msg(`${label}Effect`);
			const practice = progress.lastUse && practiceLabels[progress.lastUse];
			row.title = practice
				? msg("sheetLastUse", { effect, practice: msg(practice) })
				: effect;
			const level = element("span", "kf-sheet-level", String(progress.level));
			if (progress.improved) {
				const tick = element("span", "kf-sheet-tick", msg("sheetTick"));
				tick.setAttribute("aria-label", msg("sheetImproved"));
				level.prepend(tick);
			}
			row.append(level);
			group.append(row);
		}
		root.append(group);
	}
	root.append(element("p", "kf-sheet-practice", msg("sheetPracticeNote")));
	return root;
}
