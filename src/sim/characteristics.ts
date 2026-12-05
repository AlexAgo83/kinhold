import { HOURS_PER_DAY } from "./game-clock";

export const attributes = [
	"strength",
	"toughness",
	"agility",
	"perception",
] as const;
export const skillFamilies = {
	combat: ["melee", "ranged", "parry"],
	survival: ["stealth", "medicine", "cooking"],
	work: ["crafting", "building", "lockpicking"],
	society: ["haggling"],
} as const;

type Attribute = (typeof attributes)[number];
type Skill = (typeof skillFamilies)[keyof typeof skillFamilies][number];
type Statistic = Attribute | Skill;

const originBonuses = {
	thistlewake: { toughness: 5 },
	gleaner: { perception: 5 },
	ferryman: { strength: 5 },
};
const tradeBonuses = {
	scout: { stealth: 10, ranged: 5 },
	herbalist: { medicine: 10, cooking: 5 },
	carpenter: { building: 10, crafting: 5 },
	hunter: { ranged: 10, stealth: 5 },
};
export type Origin = keyof typeof originBonuses;
export type Trade = keyof typeof tradeBonuses;

const practice = {
	carry: ["strength", "toughness"],
	loadedWalk: ["toughness"],
	hit: ["strength", "melee"],
	dig: ["strength"],
	chop: ["strength"],
	takeHit: ["toughness"],
	tiredWork: ["toughness"],
	run: ["agility"],
	dodge: ["agility"],
	lightFight: ["agility", "melee"],
	scout: ["perception"],
	aim: ["perception", "ranged"],
	search: ["perception"],
	parry: ["parry"],
	sneak: ["stealth"],
	treat: ["medicine"],
	cook: ["cooking"],
	craft: ["crafting"],
	build: ["building"],
	pickLock: ["lockpicking"],
	haggle: ["haggling"],
} as const satisfies Record<string, readonly Statistic[]>;

export type Practice = keyof typeof practice;
type Progress = {
	level: number;
	experience: number;
	lastUse?: Practice;
	roseAt?: number;
};
export type Characteristics = Record<Statistic, Progress>;
export type LevelRise = {
	type: "levelRise";
	statistic: Statistic;
	level: number;
};

export const maximumLevel = 100;

export function startingCharacteristics(
	origin: Origin,
	trade: Trade,
): Characteristics {
	const bonus: Partial<Record<Statistic, number>> = {
		...originBonuses[origin],
		...tradeBonuses[trade],
	};
	const entries = (keys: readonly Statistic[], base: number) =>
		keys.map((key) => [
			key,
			{ level: base + (bonus[key] ?? 0), experience: 0 },
		]);
	return Object.fromEntries([
		...entries(attributes, 10),
		...entries(Object.values(skillFamilies).flat(), 1),
	]) as Characteristics;
}

/** One use at difficulty 1 is ordinary practice. The caller supplies game time in hours. */
export function train(
	stats: Characteristics,
	action: Practice,
	difficulty: number,
	hour: number,
	emit?: (event: LevelRise) => void,
) {
	if (!Number.isFinite(difficulty) || difficulty <= 0 || !Number.isFinite(hour))
		return;
	for (const statistic of practice[action]) {
		const progress = stats[statistic];
		progress.lastUse = action;
		if (progress.level === maximumLevel) continue;
		let effort = difficulty;
		while (progress.level < maximumLevel) {
			const scale = 1 + (progress.level / 6) ** 1.5;
			const remaining = (1 - progress.experience) * scale;
			if (effort < remaining) {
				progress.experience += effort / scale;
				break;
			}
			effort -= remaining;
			progress.level++;
			progress.experience = 0;
			progress.roseAt = hour;
			emit?.({ type: "levelRise", statistic, level: progress.level });
		}
	}
}

export function roseToday(progress: Progress, hour: number) {
	return (
		progress.roseAt !== undefined &&
		hour >= progress.roseAt &&
		hour - progress.roseAt < HOURS_PER_DAY
	);
}
