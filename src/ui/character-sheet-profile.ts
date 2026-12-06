import type { PlainMessage, Translator } from "./catalogs/format-message";
import type { SheetProfile, SheetSlot } from "./character-sheet-model";
import { element, icon, path } from "./dom";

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

const silhouette = {
	head: "M50 6a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z",
	torso: "M42 26h16q5 0 5 5v17q0 5-5 5H42q-5 0-5-5V31q0-5 5-5Z",
	belly: "M43 54h14q4 0 4 4v7q0 4-4 4H43q-4 0-4-4v-7q0-4 4-4Z",
	leftArm: "M69 27h3q4 0 4 5v30q0 5-4 5h-3q-4 0-4-5V32q0-5 4-5Z",
	rightArm: "M28 27h3q4 0 4 5v30q0 5-4 5h-3q-4 0-4-5V32q0-5 4-5Z",
	leftLeg: "M55 70q6 0 6 6v32q0 6-5 6t-5-6V76q0-6 4-6Z",
	rightLeg: "M45 70q4 0 4 6v32q0 6-5 6t-5-6V76q0-6 6-6Z",
};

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

export function sheetProfile(
	t: Translator,
	profile: SheetProfile,
	slots: readonly SheetSlot[],
	slot: (key: SheetSlot) => HTMLButtonElement,
) {
	const msg = t.formatMessage;
	const root = element("section", "kf-sheet-profile");
	const doll = element("div", "kf-sheet-doll");
	const figure = icon(
		100,
		path(
			"M4 10H45 M4 29L44 27 M4 48L44 40 M4 68L33 63 M4 87L35 65 M4 106L46 102 M96 10L57 22 M96 29L58 30 M96 48H58 M96 87L65 65 M96 106H54",
		),
		...profile.health.map(({ part, band }) => {
			const limb = path(silhouette[part]);
			limb.setAttribute("transform", "translate(12.5) scale(.75 1)");
			limb.dataset.part = part;
			limb.dataset.health = band;
			return limb;
		}),
	);
	figure.setAttribute("viewBox", "0 0 100 116");
	figure.setAttribute("preserveAspectRatio", "none");
	doll.append(figure, ...slots.map(slot));

	const health = element("div", "kf-sheet-health");
	health.append(
		...profile.health.map(({ part, value, band }) => {
			const row = gauge(msg(partLabels[part]), value, profile.maxCondition);
			row.dataset.health = band;
			return row;
		}),
	);
	const condition = element("div", "kf-sheet-condition");
	condition.append(health);
	if (profile.wound) {
		const { part, days } = profile.wound;
		condition.append(
			element(
				"p",
				"",
				msg(days === 1 ? "sheetWoundOneDay" : "sheetWound", {
					part: msg(partLabels[part]),
					days,
				}),
			),
		);
	}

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

	root.append(doll, condition, gauges);
	return root;
}

export function sheetCharacteristics(t: Translator, profile: SheetProfile) {
	const msg = t.formatMessage;
	const root = element("section", "kf-sheet-characteristics");
	const values = element("dl", "kf-sheet-attributes");
	for (const { statistic, level } of profile.attributes) {
		const pair = element("div");
		pair.append(
			element("dt", "", msg(statisticLabels[statistic])),
			element("dd", "", String(level)),
		);
		values.append(pair);
	}
	root.append(values);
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
