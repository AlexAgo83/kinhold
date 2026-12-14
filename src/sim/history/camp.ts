import { seededRandom } from "../random";
import {
	advanceFields,
	createFieldState,
	type FieldState,
	fieldSide,
	type ResourceFields,
	stepsPerYear,
} from "../world/resource-fields";
import {
	ageOf,
	alive,
	type CampHistory,
	createCamp,
	leave,
	stepCamp,
	welcome,
} from "./people";

/**
 * Camps of a region over the years (docs/design/world-history.md, slice 3): founders settle where life is possible, camps
 * grow with their births and newcomers, split when they outgrow their site (the new camp keeps a tie to the old one)
 * and die out into ruins. All camps of a region eat from the same fields, so they crowd one another. Pure and
 * deterministic, one season a step.
 */

export type Camp = {
	/** The people and their lives; the step of its series is the region's step. */
	people: CampHistory;
	cell: number;
	foundedStep: number;
	/** The step it died out, or -1. */
	endStep: number;
	/** The camp it split from, or -1: the tie kept with it. */
	parent: number;
	/** The cause index of the last death, once the camp has ended. */
	endCause: number;
	peak: number;
};

export type Region = {
	seed: number;
	fields: ResourceFields;
	fieldState: FieldState;
	camps: Camp[];
	step: number;
	years: number;
	rng: () => number;
	/** The camps standing now, kept as they come and go. */
	standing: number;
	/** Per step: the camps standing and the people living in the region. */
	campSeries: Uint16Array;
	populationSeries: Uint32Array;
};

/** The sites need a river within about three cells and enough game and berries. */
const minWater = 1200;
const minFood = 500;
/** Cells (Chebyshev) between two standing camps. */
const spacing = 4;
const maxCamps = 60;
const splitSize = 20;

export type Tier = "camp" | "hamlet" | "village";
/** A name for what stands: under 10 people a camp, to 24 a hamlet, more a village (docs/design/npc-life.md). */
export const tierOf = (living: number): Tier =>
	living >= 25 ? "village" : living >= 10 ? "hamlet" : "camp";

const viable = (fields: ResourceFields, cell: number) =>
	(fields.capacity.water[cell] as number) >= minWater &&
	(fields.capacity.game[cell] as number) +
		(fields.capacity.berries[cell] as number) >=
		minFood;

const score = (fields: ResourceFields, cell: number) =>
	(fields.capacity.game[cell] as number) +
	(fields.capacity.berries[cell] as number) +
	(fields.capacity.herbs[cell] as number) / 2 +
	(fields.capacity.water[cell] as number) / 3;

const standing = (camp: Camp) => camp.endStep < 0;
const column = (cell: number) => cell % fieldSide;
const row = (cell: number) => (cell / fieldSide) | 0;
const distance = (a: number, b: number) =>
	Math.max(Math.abs(column(a) - column(b)), Math.abs(row(a) - row(b)));

function free(region: Region, cell: number, except = -1) {
	for (let i = 0; i < region.camps.length; i++) {
		const camp = region.camps[i] as Camp;
		if (i !== except && standing(camp) && distance(camp.cell, cell) < spacing)
			return false;
	}
	return true;
}

/**
 * The best viable free cell of an area of the grid with a little noise, or -1. `around` and the reaches limit the
 * search to a ring of the parent camp when a camp splits.
 */
function findSite(
	region: Region,
	area: { column: number; row: number; size: number },
	around = -1,
	least = 0,
	most = fieldSide,
) {
	let best = -1;
	let top = -1;
	for (let y = area.row; y < area.row + area.size; y++)
		for (let x = area.column; x < area.column + area.size; x++) {
			const cell = y * fieldSide + x;
			if (!viable(region.fields, cell) || !free(region, cell)) continue;
			if (around >= 0) {
				const away = distance(around, cell);
				if (away < least || away > most) continue;
			}
			const value = score(region.fields, cell) * (0.8 + region.rng() * 0.4);
			if (value > top) {
				top = value;
				best = cell;
			}
		}
	return best;
}

function found(
	region: Region,
	cell: number,
	founders: number,
	parent: number,
): Camp {
	const people = createCamp(
		region.seed,
		region.fields,
		cell,
		region.years,
		founders,
		{
			fieldState: region.fieldState,
			startStep: region.step,
			rngSeed: region.seed + region.camps.length * 7919 + region.step,
		},
	);
	const camp: Camp = {
		people,
		cell,
		foundedStep: region.step,
		endStep: -1,
		parent,
		endCause: 0,
		peak: founders,
	};
	region.camps.push(camp);
	region.standing++;
	return camp;
}

/** A region with its first camps: up to `first` founding bands at the best sites of the area. */
export function createRegion(
	seed: number,
	fields: ResourceFields,
	area: { column: number; row: number; size: number },
	years: number,
	first = 6,
): Region {
	const region: Region = {
		seed,
		fields,
		fieldState: createFieldState(fields),
		camps: [],
		standing: 0,
		step: 0,
		years,
		rng: seededRandom(seed ^ 0xca3b),
		campSeries: new Uint16Array(years * stepsPerYear + 1),
		populationSeries: new Uint32Array(years * stepsPerYear + 1),
	};
	for (let i = 0; i < first; i++) {
		const cell = findSite(region, area);
		if (cell < 0) break;
		found(region, cell, 6, -1);
	}
	tally(region);
	return region;
}

function tally(region: Region) {
	let camps = 0;
	let people = 0;
	for (const camp of region.camps)
		if (standing(camp)) {
			camps++;
			people += camp.people.living;
		}
	const at = Math.min(region.campSeries.length - 1, region.step);
	region.campSeries[at] = camps;
	region.populationSeries[at] = people;
}

/** One season of the whole region. */
export function stepRegion(
	region: Region,
	area: { column: number; row: number; size: number },
) {
	const standingNow = region.camps.length;
	for (let i = 0; i < standingNow; i++) {
		const camp = region.camps[i] as Camp;
		if (!standing(camp)) continue;
		stepCamp(camp.people);
		if (camp.people.living > camp.peak) camp.peak = camp.people.living;
		if (camp.people.living === 0) {
			camp.endStep = region.step + 1;
			camp.endCause = camp.people.lastCause;
			region.standing--;
		} else if (camp.people.living >= splitSize && region.camps.length < 200)
			split(region, i, area);
	}
	// Newcomers: now and then a band arrives and settles a free site.
	if (region.rng() < 0.04 && region.standing < maxCamps) {
		const cell = findSite(region, area);
		if (cell >= 0) found(region, cell, 3 + ((region.rng() * 3) | 0), -1);
	}
	advanceFields(region.fieldState);
	region.step++;
	tally(region);
}

/** A third of the adults leave an overgrown camp for a site of their own, keeping a tie. */
function split(
	region: Region,
	parentIndex: number,
	area: { column: number; row: number; size: number },
) {
	const parent = region.camps[parentIndex] as Camp;
	const cell = findSite(region, area, parent.cell, spacing, 10);
	if (cell < 0) return;
	const child = found(region, cell, 0, parentIndex);
	const people = parent.people;
	let moved = 0;
	const want = (people.living / 3) | 0;
	for (let i = 0; i < people.count && moved < want; i++) {
		if (!alive(people, i)) continue;
		const age = ageOf(people, i);
		if (age < 16 || age > 45) continue;
		welcome(child.people, region.step - age * stepsPerYear, {
			camp: people,
			person: i,
		});
		leave(people, i);
		moved++;
	}
	const share = people.store / 3;
	child.people.store = share;
	people.store -= share;
	if (moved === 0) {
		child.endStep = region.step;
		child.endCause = 0;
		region.standing--;
	}
	child.peak = child.people.living;
}

/** Runs the whole region for its years. */
export function runRegion(
	seed: number,
	fields: ResourceFields,
	area: { column: number; row: number; size: number },
	years: number,
	first = 6,
) {
	const region = createRegion(seed, fields, area, years, first);
	for (let step = 0; step < years * stepsPerYear; step++)
		stepRegion(region, area);
	return region;
}

export type Ruin = {
	camp: number;
	cell: number;
	foundedStep: number;
	endStep: number;
	cause: number;
	peak: number;
};

/** The camps that ended, oldest ruin first. */
export function ruinsOf(region: Region): Ruin[] {
	const ruins: Ruin[] = [];
	region.camps.forEach((camp, index) => {
		if (!standing(camp))
			ruins.push({
				camp: index,
				cell: camp.cell,
				foundedStep: camp.foundedStep,
				endStep: camp.endStep,
				cause: camp.endCause,
				peak: camp.peak,
			});
	});
	return ruins.sort((a, b) => a.endStep - b.endStep);
}

/** The camps standing at a step, with their size then. */
export function campsAt(region: Region, step: number) {
	const out: { index: number; cell: number; size: number; parent: number }[] =
		[];
	region.camps.forEach((camp, index) => {
		if (camp.foundedStep > step) return;
		if (camp.endStep >= 0 && camp.endStep <= step) return;
		out.push({
			index,
			cell: camp.cell,
			size:
				camp.people.series[Math.min(step, camp.people.series.length - 1)] ?? 0,
			parent: camp.parent,
		});
	});
	return out;
}
