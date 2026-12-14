import { seededRandom } from "../random";
import {
	advanceFields,
	createFieldState,
	type FieldState,
	fieldSide,
	levelAt,
	type ResourceFields,
	stepsPerYear,
	takeFrom,
} from "../world/resource-fields";

/**
 * People of the history (docs/design/world-history.md, slice 2): a person is a record in typed arrays, born, aged and
 * killed by seasonal steps, for one camp that eats from the resource fields. Pure and deterministic: the project's
 * seeded random, integers and plain arithmetic, no clock. Births, ageing and deaths belong to the history only; the live
 * game keeps people ageless (decisions of 2026-12-10 and 2026-12-14).
 */

export const roleNames = [
	"child",
	"hunter",
	"gatherer",
	"keeper",
	"elder",
] as const;
type Role = (typeof roleNames)[number];
const causes = ["alive", "age", "hunger", "fight", "left"] as const;
export type Cause = (typeof causes)[number];
const skillNames = ["hunting", "gathering", "crafting", "fighting"] as const;
const skillCount = skillNames.length;

/** The most people one camp's history holds, born or founding; later births are dropped. */
const peopleCapacity = 2048;
const eventCapacity = 16384;
/** What the camps of a region keep, smaller than a lone camp: about five hundred lives and the events of their biographies. */
export const regionCapacity = { people: 512, events: 4096 };
const adultAge = 14;
const elderAge = 60;
/** Food a person eats in a season, in field units; a child eats half. */
const ration = 24;

type EventKind = "born" | "role" | "child" | "died";
const eventKinds: readonly EventKind[] = ["born", "role", "child", "died"];

export type CampHistory = {
	seed: number;
	fields: ResourceFields;
	fieldState: FieldState;
	/** The cell the camp stands on. */
	cell: number;
	step: number;
	count: number;
	/** The living, by id and in ascending order, so a step walks them and not the dead; `liveN` of them. */
	live: Uint16Array;
	liveN: number;
	/** Per person. */
	birth: Int32Array;
	death: Int32Array;
	cause: Uint8Array;
	mother: Int32Array;
	role: Uint8Array;
	skills: Uint8Array;
	/** The food in store, in field units. */
	store: number;
	/** Events, for biographies: step, person, kind index, detail. */
	events: {
		count: number;
		step: Int32Array;
		person: Int32Array;
		kind: Uint8Array;
		detail: Int32Array;
	};
	/** Living people at the end of each step; index 0 is the start. */
	series: Uint16Array;
	extinctStep: number;
	rng: () => number;
	/** True when the fields are shared with other camps: the region advances them once a step, not the camp. */
	shared: boolean;
	/** The share of its need the store covered last step, from 0 to 1, and the people living after it. */
	fed: number;
	living: number;
	/** The cause index of the last death, for the ruin a dead camp leaves. */
	lastCause: number;
};

const note = (h: CampHistory, person: number, kind: EventKind, detail = 0) => {
	const e = h.events;
	if (e.count >= e.step.length) return;
	e.step[e.count] = h.step;
	e.person[e.count] = person;
	e.kind[e.count] = eventKinds.indexOf(kind);
	e.detail[e.count] = detail;
	e.count++;
};

export const ageOf = (h: CampHistory, person: number, step = h.step) =>
	((step - (h.birth[person] as number)) / stepsPerYear) | 0;

export const alive = (h: CampHistory, person: number) =>
	(h.death[person] as number) < 0;

function addPerson(h: CampHistory, birthStep: number, mother: number) {
	if (h.count >= h.live.length) return -1;
	const id = h.count++;
	h.birth[id] = birthStep;
	h.death[id] = -1;
	h.mother[id] = mother;
	h.role[id] = 0;
	for (let skill = 0; skill < skillCount; skill++)
		h.skills[id * skillCount + skill] = (h.rng() * 40) | 0;
	h.live[h.liveN++] = id;
	return id;
}

/** A camp of founders at a cell, ready to step. Founders are adults of 18 to 32. */
export function createCamp(
	seed: number,
	fields: ResourceFields,
	cell: number,
	years: number,
	founders = 6,
	options: {
		fieldState?: FieldState;
		startStep?: number;
		rngSeed?: number;
		capacity?: { people: number; events: number };
	} = {},
): CampHistory {
	const startStep = options.startStep ?? 0;
	const people = options.capacity?.people ?? peopleCapacity;
	const events = options.capacity?.events ?? eventCapacity;
	const h: CampHistory = {
		seed,
		fields,
		fieldState: options.fieldState ?? createFieldState(fields),
		cell,
		step: startStep,
		count: 0,
		live: new Uint16Array(people),
		liveN: 0,
		birth: new Int32Array(people),
		death: new Int32Array(people),
		cause: new Uint8Array(people),
		mother: new Int32Array(people),
		role: new Uint8Array(people),
		skills: new Uint8Array(people * skillCount),
		store: 0,
		events: {
			count: 0,
			step: new Int32Array(events),
			person: new Int32Array(events),
			kind: new Uint8Array(events),
			detail: new Int32Array(events),
		},
		series: new Uint16Array(years * stepsPerYear + 1),
		extinctStep: -1,
		rng: seededRandom((options.rngSeed ?? seed) ^ 0x5eed),
		shared: options.fieldState !== undefined,
		fed: 1,
		living: 0,
		lastCause: 0,
	};
	for (let i = 0; i < founders; i++) {
		const age = 18 + ((h.rng() * 14) | 0);
		const id = addPerson(h, startStep - age * stepsPerYear, -1);
		h.role[id] = 1 + (i & 1);
		note(h, id, "born");
		note(h, id, "role", h.role[id] as number);
	}
	h.living = h.liveN;
	h.series[startStep] = h.count;
	return h;
}

/** Drops the dead from the live list, keeping the order. */
function prune(h: CampHistory) {
	let n = 0;
	for (let k = 0; k < h.liveN; k++) {
		const id = h.live[k] as number;
		if (alive(h, id)) h.live[n++] = id;
	}
	h.liveN = n;
}

/** The best of the nine cells round the camp for a field kind. */
function bestCell(h: CampHistory, kind: "game" | "berries") {
	const column = h.cell % fieldSide;
	const row = (h.cell / fieldSide) | 0;
	let best = h.cell;
	let level = -1;
	for (let dy = -1; dy <= 1; dy++)
		for (let dx = -1; dx <= 1; dx++) {
			const x = column + dx;
			const y = row + dy;
			if (x < 0 || y < 0 || x >= fieldSide || y >= fieldSide) continue;
			const cell = y * fieldSide + x;
			const value = levelAt(h.fieldState, kind, cell);
			if (value > level) {
				level = value;
				best = cell;
			}
		}
	return best;
}

function die(h: CampHistory, person: number, cause: Cause) {
	h.death[person] = h.step;
	h.cause[person] = causes.indexOf(cause);
	h.lastCause = h.cause[person] as number;
	note(h, person, "died", h.cause[person] as number);
}

/** One season of the camp: work and eat, then births, deaths and role changes. */
export function stepCamp(h: CampHistory) {
	if (h.extinctStep >= 0) {
		h.step++;
		h.series[Math.min(h.series.length - 1, h.step)] = 0;
		return;
	}
	prune(h);
	// 1. Work: hunters and gatherers take from the fields round the camp.
	// The richest cell of each kind is looked for once a step; workers then take from it in turn.
	const gameCell = bestCell(h, "game");
	const berryCell = bestCell(h, "berries");
	let produced = 0;
	let need = 0;
	for (let k = 0; k < h.liveN; k++) {
		const i = h.live[k] as number;
		const age = ageOf(h, i);
		need += age < adultAge ? ration / 2 : ration;
		const role = h.role[i] as number;
		if (role !== 1 && role !== 2) continue;
		const skill = h.skills[i * skillCount + (role === 1 ? 0 : 1)] as number;
		const kind = role === 1 ? "game" : "berries";
		const effort = 50 + skill / 4;
		let got = takeFrom(
			h.fieldState,
			kind,
			role === 1 ? gameCell : berryCell,
			effort,
		);
		// Out of berries (winter), a gatherer digs for roots and herbs.
		if (role === 2 && got < effort / 2)
			got += takeFrom(h.fieldState, "herbs", h.cell, effort - got);
		produced += got;
		// Practice: a skill grows by use, the more slowly the higher it is.
		const slot = i * skillCount + (role === 1 ? 0 : 1);
		if (h.rng() < (255 - skill) / 700) h.skills[slot] = skill + 1;
	}
	// 2. Eat: the store spoils a little, then feeds everyone as far as it goes.
	h.store = ((h.store * 3) >> 2) + produced;
	const fed = need === 0 ? 1 : Math.min(1, h.store / need);
	h.fed = fed;
	h.store = Math.max(0, h.store - need);
	// 3. Deaths: age, hunger, a raid.
	for (let k = 0; k < h.liveN; k++) {
		const i = h.live[k] as number;
		const age = ageOf(h, i);
		let risk = 0.0004;
		if (age >= 45) risk += ((age - 45) / 35) * ((age - 45) / 35) * 0.12;
		if (h.rng() < Math.min(0.6, risk)) die(h, i, "age");
		else if (fed < 1 && h.rng() < (1 - fed) * 0.3) die(h, i, "hunger");
	}
	if (h.rng() < 0.012) {
		const victims = 1 + ((h.rng() * 3) | 0);
		for (let n = 0; n < victims; n++) {
			const pick = (h.rng() * h.count) | 0;
			if (alive(h, pick) && ageOf(h, pick) >= adultAge) die(h, pick, "fight");
		}
	}
	prune(h);
	// 4. Births: a fed camp with a store beyond its need has children.
	if (fed >= 1 && h.store > need) {
		const parents = h.liveN;
		for (let k = 0; k < parents; k++) {
			const i = h.live[k] as number;
			const age = ageOf(h, i);
			if (age < 18 || age > 42) continue;
			if (h.rng() < 0.012) {
				const child = addPerson(h, h.step, i);
				if (child >= 0) {
					note(h, child, "born", i);
					note(h, i, "child", child);
				}
			}
		}
	}
	// 5. Roles: children come of age, the old rest, the others lean on what the camp lacks.
	let hunters = 0;
	let workers = 0;
	for (let k = 0; k < h.liveN; k++) {
		const role = h.role[h.live[k] as number];
		if (role === 1) hunters++;
		if (role === 1 || role === 2) workers++;
	}
	for (let k = 0; k < h.liveN; k++) {
		const i = h.live[k] as number;
		const age = ageOf(h, i);
		const before = h.role[i] as number;
		let role = before;
		if (age < adultAge) role = 0;
		else if (age >= elderAge) role = 4;
		else if (before === 0 || before === 4 || (h.step & 7) === 0) {
			const hunt = h.skills[i * skillCount] as number;
			const gather = h.skills[i * skillCount + 1] as number;
			const wantsHunter =
				hunters * 5 < workers * 2 ||
				(hunt > gather && hunters * 5 < workers * 3);
			role = age >= 40 && h.rng() < 0.2 ? 3 : wantsHunter ? 1 : 2;
		}
		if (role !== before) {
			if (before === 1) hunters--;
			if (role === 1) hunters++;
			h.role[i] = role;
			note(h, i, "role", role);
		}
	}
	h.step++;
	const count = h.liveN;
	h.living = count;
	h.series[Math.min(h.series.length - 1, h.step)] = count;
	if (!h.shared) advanceFields(h.fieldState);
	if (count === 0) h.extinctStep = h.step;
}

/** Runs a camp for `years` years from founders at a cell. */
export function runCamp(
	seed: number,
	fields: ResourceFields,
	cell: number,
	years: number,
	founders = 6,
) {
	const h = createCamp(seed, fields, cell, years, founders);
	for (let step = 0; step < years * stepsPerYear; step++) stepCamp(h);
	return h;
}

/** The camp cell of a seed: the richest in game and berries near the centre of the area the fields cover. */
export function chooseSite(
	fields: ResourceFields,
	near: number,
	reach: number,
) {
	const column = near % fieldSide;
	const row = (near / fieldSide) | 0;
	let best = near;
	let score = -1;
	for (let y = row - reach; y <= row + reach; y++)
		for (let x = column - reach; x <= column + reach; x++) {
			if (x < 0 || y < 0 || x >= fieldSide || y >= fieldSide) continue;
			const cell = y * fieldSide + x;
			const value =
				(fields.capacity.game[cell] as number) +
				(fields.capacity.berries[cell] as number) +
				(fields.capacity.water[cell] as number) / 2;
			if (value > score) {
				score = value;
				best = cell;
			}
		}
	return best;
}

export type BiographyLine = {
	step: number;
	kind: EventKind;
	/** The role index for `role`, the other person for `child`, the cause index for `died`, the mother for `born`. */
	detail: number;
};

/** What the record knows of a person, in order. */
export function biography(h: CampHistory, person: number): BiographyLine[] {
	const lines: BiographyLine[] = [];
	const e = h.events;
	for (let i = 0; i < e.count; i++)
		if (e.person[i] === person)
			lines.push({
				step: e.step[i] as number,
				kind: eventKinds[e.kind[i] as number] as EventKind,
				detail: e.detail[i] as number,
			});
	return lines;
}

/** The people who lived longest, oldest first, for the Studio to offer a biography of. */
export function longestLived(h: CampHistory, take: number) {
	const ids = Array.from({ length: h.count }, (_, i) => i);
	const lived = (i: number) =>
		(alive(h, i) ? h.step : (h.death[i] as number)) - (h.birth[i] as number);
	ids.sort((a, b) => lived(b) - lived(a) || a - b);
	return ids.slice(0, take);
}

/** A person arrives at a camp, with the skills it had where it came from (random ones if none). */
export function welcome(
	h: CampHistory,
	birthStep: number,
	skillsFrom?: { camp: CampHistory; person: number },
) {
	const id = addPerson(h, birthStep, -1);
	if (id < 0) return id;
	if (skillsFrom)
		for (let skill = 0; skill < skillCount; skill++)
			h.skills[id * skillCount + skill] = skillsFrom.camp.skills[
				skillsFrom.person * skillCount + skill
			] as number;
	h.role[id] = 2;
	note(h, id, "born");
	note(h, id, "role", 2);
	h.living++;
	return id;
}

/** A person leaves the camp to live elsewhere: their record here closes with the cause "left". */
export function leave(h: CampHistory, person: number) {
	die(h, person, "left");
	h.living--;
}
