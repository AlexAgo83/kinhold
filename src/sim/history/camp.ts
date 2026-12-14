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
	blockOf,
	blocks,
	column,
	findNear,
	findSite,
	free,
	row,
	spacing,
	viable,
	waterDistances,
} from "./camp-sites";
import {
	ageOf,
	alive,
	type CampHistory,
	createCamp,
	leave,
	regionCapacity,
	stepCamp,
	welcome,
} from "./people";

/**
 * Camps of a region over the years (docs/design/world-history.md, slices 3 and 4): founders settle where life is
 * possible, camps grow with their births and newcomers, split when they outgrow their site (the new camp keeps a
 * tie to the old one) and die out into ruins. All camps of a region eat from the same fields, so they crowd one
 * another. The region may be the whole map. Pure and deterministic, one season a step.
 */

type Camp = {
	/** The people and their lives, until the camp ends: a ruin keeps only its record. */
	people: CampHistory | undefined;
	cell: number;
	foundedStep: number;
	/** The step it died out, or -1. */
	endStep: number;
	/** The camp it split from, or -1: the tie kept with it. */
	parent: number;
	/** The cause index of the last death, once the camp has ended. */
	endCause: number;
	peak: number;
	/** Its living people at the end of each region step: the people record's own series, shared. */
	series: Uint16Array;
	/** The step before which it does not look for a site again, after finding none. */
	retryStep: number;
};

/** What a camp leaves for a reader that has no use for its people: the Studio gets this from the worker. */
export type CampRecord = Omit<Camp, "people" | "retryStep">;

export type Area = { column: number; row: number; size: number };

/** The whole 256 by 256 grid. */
export const wholeMap: Area = { column: 0, row: 0, size: fieldSide };

export type Region = {
	seed: number;
	area: Area;
	fields: ResourceFields;
	fieldState: FieldState;
	/** Per cell: cells to the nearest river bank, 1 to `waterReach`, or 0 when none is that near. */
	waterDistance: Uint8Array;
	/** Standing camps per block of the grid, for the crowding of a site. */
	crowd: Uint8Array;
	/** Viable cells of the area, ascending: where bands may settle. */
	sites: Int32Array;
	/** Per cell: the index of the standing camp there plus one, or 0. */
	taken: Uint16Array;
	/** New bands tried per season, and the most camps standing at once. */
	arrivals: number;
	limit: number;
	camps: Camp[];
	/** The camps standing now, kept as they come and go. */
	standing: number;
	step: number;
	years: number;
	rng: () => number;
	/** Per step: the camps standing and the people living in the region. */
	campSeries: Uint16Array;
	populationSeries: Uint32Array;
};

const splitSize = 20;
/** The base rates are for a region of 41 by 41 cells; a larger one takes them in proportion. */
const baseArea = 41 * 41;
const baseArrivals = 0.04;
const baseLimit = 60;

export type Tier = "camp" | "hamlet" | "village";
/** A name for what stands: under 10 people a camp, to 24 a hamlet, more a village (docs/design/npc-life.md). */
export const tierOf = (living: number): Tier =>
	living >= 25 ? "village" : living >= 10 ? "hamlet" : "camp";

const standing = (camp: CampRecord) => camp.endStep < 0;

function found(
	region: Region,
	cell: number,
	founders: number,
	parent: number,
	/** The step it first counts at: the end of the step being lived, so the next one it takes its first season. */
	at = region.step + 1,
): Camp {
	const people = createCamp(
		region.seed,
		region.fields,
		cell,
		region.years,
		founders,
		{
			fieldState: region.fieldState,
			startStep: at,
			rngSeed: region.seed + region.camps.length * 7919 + region.step,
			capacity: regionCapacity,
		},
	);
	const camp: Camp = {
		people,
		cell,
		foundedStep: at,
		endStep: -1,
		parent,
		endCause: 0,
		peak: founders,
		series: people.series,
		retryStep: 0,
	};
	region.camps.push(camp);
	region.taken[cell] = region.camps.length;
	region.crowd[blockOf(cell)] = (region.crowd[blockOf(cell)] as number) + 1;
	region.standing++;
	return camp;
}

/** A camp ends: its cell is free again and its people are let go, the record staying. */
function end(region: Region, camp: Camp, step: number, cause: number) {
	camp.endStep = step;
	camp.endCause = cause;
	region.taken[camp.cell] = 0;
	region.crowd[blockOf(camp.cell)] =
		(region.crowd[blockOf(camp.cell)] as number) - 1;
	region.standing--;
	camp.people = undefined;
}

export type RegionOptions = {
	/** Founding bands at the start. */
	first?: number;
	/** New bands tried each season, and the most camps standing at once; by default the base rates scaled to the area. */
	arrivals?: number;
	limit?: number;
};

/** A region with its first camps: up to `first` founding bands at good sites of the area. */
export function createRegion(
	seed: number,
	fields: ResourceFields,
	area: Area,
	years: number,
	options: RegionOptions = {},
): Region {
	const ratio = (area.size * area.size) / baseArea;
	const waterDistance = waterDistances(fields);
	const sites: number[] = [];
	for (let y = area.row; y < area.row + area.size; y++)
		for (let x = area.column; x < area.column + area.size; x++) {
			const cell = y * fieldSide + x;
			if (viable(fields, cell)) sites.push(cell);
		}
	const region: Region = {
		seed,
		area,
		fields,
		fieldState: createFieldState(fields),
		waterDistance,
		crowd: new Uint8Array(blocks * blocks),
		sites: Int32Array.from(sites),
		taken: new Uint16Array(fieldSide * fieldSide),
		arrivals: options.arrivals ?? baseArrivals * ratio,
		limit: options.limit ?? Math.round(baseLimit * Math.min(ratio, 4)),
		camps: [],
		standing: 0,
		step: 0,
		years,
		rng: seededRandom(seed ^ 0xca3b),
		campSeries: new Uint16Array(years * stepsPerYear + 1),
		populationSeries: new Uint32Array(years * stepsPerYear + 1),
	};
	for (let i = 0; i < (options.first ?? 6); i++) {
		const cell = findSite(region);
		if (cell < 0) break;
		found(region, cell, 6, -1, 0);
	}
	tally(region);
	return region;
}

function tally(region: Region) {
	let camps = 0;
	let people = 0;
	for (const camp of region.camps)
		if (camp.people) {
			camps++;
			people += camp.people.living;
		}
	const at = Math.min(region.campSeries.length - 1, region.step);
	region.campSeries[at] = camps;
	region.populationSeries[at] = people;
}

/** One season of the whole region. */
function stepRegion(region: Region) {
	const standingNow = region.camps.length;
	for (let i = 0; i < standingNow; i++) {
		const camp = region.camps[i] as Camp;
		const people = camp.people;
		if (!people) continue;
		stepCamp(people);
		if (people.living > camp.peak) camp.peak = people.living;
		if (people.living === 0)
			end(region, camp, region.step + 1, people.lastCause);
		else if (
			people.living >= splitSize &&
			region.standing < region.limit &&
			region.step >= camp.retryStep
		)
			split(region, i);
	}
	// Newcomers: now and then a band arrives and settles a free site.
	let tries = Math.floor(region.arrivals);
	if (region.rng() < region.arrivals - tries) tries++;
	for (let t = 0; t < tries && region.standing < region.limit; t++) {
		const cell = findSite(region);
		if (cell >= 0) found(region, cell, 3 + ((region.rng() * 3) | 0), -1);
	}
	advanceFields(region.fieldState);
	region.step++;
	tally(region);
}

/** A third of the adults leave an overgrown camp for a site of their own, keeping a tie. */
function split(region: Region, parentIndex: number) {
	const parent = region.camps[parentIndex] as Camp;
	const people = parent.people as CampHistory;
	const cell = findNear(region, parent.cell, spacing, 10);
	if (cell < 0) {
		// No room near: look again in five years, not every season.
		parent.retryStep = region.step + 5 * stepsPerYear;
		return;
	}
	const child = found(region, cell, 0, parentIndex);
	const kin = child.people as CampHistory;
	let moved = 0;
	const want = (people.living / 3) | 0;
	for (let k = 0; k < people.liveN && moved < want; k++) {
		const id = people.live[k] as number;
		if (!alive(people, id)) continue;
		const age = ageOf(people, id);
		if (age < 16 || age > 45) continue;
		welcome(kin, region.step - age * stepsPerYear, {
			camp: people,
			person: id,
		});
		leave(people, id);
		moved++;
	}
	const share = people.store / 3;
	kin.store = share;
	people.store -= share;
	if (moved === 0) end(region, child, region.step, 0);
	child.peak = kin.living;
}

export type RunOptions = RegionOptions & {
	/** Called every `every` steps and at the end, with the region as it stands. */
	onProgress?: (region: Region) => void;
	every?: number;
};

/** Runs the whole region for its years. */
export function runRegion(
	seed: number,
	fields: ResourceFields,
	area: Area,
	years: number,
	options: RunOptions = {},
) {
	const region = createRegion(seed, fields, area, years, options);
	const total = years * stepsPerYear;
	const every = options.every ?? 40;
	for (let step = 0; step < total; step++) {
		stepRegion(region);
		if (
			options.onProgress &&
			(region.step % every === 0 || region.step === total)
		)
			options.onProgress(region);
	}
	return region;
}

/** A region's camps and counts, without its people or fields: what crosses from the worker to the Studio. */
export type RegionSummary = {
	step: number;
	camps: CampRecord[];
	campSeries: Uint16Array;
	populationSeries: Uint32Array;
};

export function summarise(region: Region): RegionSummary {
	return {
		step: region.step,
		camps: region.camps.map(
			({ people: _people, retryStep: _retry, ...record }) => record,
		),
		campSeries: region.campSeries,
		populationSeries: region.populationSeries,
	};
}

/** A number that stands for everything the region holds, to pin its determinism. */
export function regionChecksum(region: RegionSummary | Region) {
	let hash = 2166136261;
	const mix = (value: number) => {
		hash = Math.imul(hash ^ (value | 0), 16777619);
	};
	for (const value of region.campSeries) mix(value);
	for (const value of region.populationSeries) mix(value);
	for (const camp of region.camps) {
		mix(camp.cell);
		mix(camp.foundedStep);
		mix(camp.endStep);
		mix(camp.parent);
		mix(camp.peak);
		mix(camp.endCause);
	}
	return hash | 0;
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
export function ruinsOf(region: { camps: readonly CampRecord[] }): Ruin[] {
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
export function campsAt(
	region: { camps: readonly CampRecord[] },
	step: number,
) {
	const out: { index: number; cell: number; size: number; parent: number }[] =
		[];
	region.camps.forEach((camp, index) => {
		if (camp.foundedStep > step) return;
		if (camp.endStep >= 0 && camp.endStep <= step) return;
		out.push({
			index,
			cell: camp.cell,
			size: camp.series[Math.min(step, camp.series.length - 1)] ?? 0,
			parent: camp.parent,
		});
	});
	return out;
}
