import { biomeWeightsAt, coarseHeightAt } from "./coarse-field";
import { seaLevel } from "./island";
import { valueNoise } from "./noise";
import { riverDistanceSquared, waterways } from "./polylines";
import { planMinX, planMinY } from "./world-plan";

/**
 * Resource fields (docs/design/world-history.md, slice 1): game, berries, herbs, water, wood and stone as living
 * fields on a coarse grid. Each cell has a fixed capacity from its biome, height and nearness to water; the level
 * it offers follows the season, and what is taken from it leaves a deficit that regrows. Pure and deterministic:
 * integers and the determinism kit only, no trigonometry, no clock.
 *
 * The level of a cell is `max(0, capacity * season - deficit)`, so a cell nobody touched costs nothing to keep and
 * only the cells with a deficit are stepped.
 */

export const fieldKinds = [
	"game",
	"berries",
	"herbs",
	"water",
	"wood",
	"stone",
] as const;
export type FieldKind = (typeof fieldKinds)[number];

/** The metres between two cells of the grid, and the cells along a side (the plan is 32,768 m both ways). */
export const fieldCell = 128;
export const fieldSide = 256;
export const fieldCells = fieldSide * fieldSide;

/** The step of the history is one season; four make a year. */
export const stepsPerYear = 4;
export const seasonOf = (step: number) => step & 3;
export const yearOf = (step: number) => step >> 2;

/** The share of capacity a season allows, in sixteenths: spring, summer, autumn, winter. */
const seasonShare: Record<
	FieldKind,
	readonly [number, number, number, number]
> = {
	game: [16, 16, 14, 10],
	berries: [4, 14, 16, 0],
	herbs: [14, 16, 8, 2],
	water: [16, 16, 16, 16],
	wood: [16, 16, 16, 16],
	stone: [16, 16, 16, 16],
};

/** The share of a deficit that regrows each step, in sixty-fourths. */
const regrowth: Record<FieldKind, number> = {
	game: 20,
	berries: 48,
	herbs: 24,
	water: 64,
	wood: 6,
	stone: 2,
};

/** Capacity of each field in the order of the biomes (Lanternfell, Saltmeadow, Ochre Steps, Thistlewake), in sixteenths. */
const biomeBase: Record<FieldKind, readonly [number, number, number, number]> =
	{
		game: [7, 11, 5, 14],
		berries: [5, 4, 2, 12],
		herbs: [7, 9, 3, 12],
		water: [0, 0, 0, 0],
		wood: [14, 3, 2, 9],
		stone: [13, 2, 14, 5],
	};

const layerPatch = 971;
const maxCapacity = 4096;

export type ResourceFields = {
	seed: number;
	/** Capacity per cell, 0 to 4096, in the order of `fieldKinds`. Water is the nearness to a river, fixed all year. */
	capacity: Record<FieldKind, Uint16Array>;
};

const clamp01 = (value: number) => (value <= 0 ? 0 : Math.min(value, 1));

/** The capacities of every cell of the grid: a pure function of the seed, computed once. */
export type FieldWindow = {
	column: number;
	row: number;
	size: number;
};

/**
 * The capacities of the cells of a window of the grid (the whole grid by default); the others stay empty. A test or a
 * view that needs a few cells does not pay for the whole plan.
 */
export function resourceFields(
	seed: number,
	window: FieldWindow = { column: 0, row: 0, size: fieldSide },
): ResourceFields {
	const capacity = Object.fromEntries(
		fieldKinds.map((kind) => [kind, new Uint16Array(fieldCells)]),
	) as Record<FieldKind, Uint16Array>;
	const waters = waterways(seed);
	for (let row = window.row; row < window.row + window.size; row++)
		for (
			let column = window.column;
			column < window.column + window.size;
			column++
		) {
			const x = planMinX + (column + 0.5) * fieldCell;
			const y = planMinY + (row + 0.5) * fieldCell;
			const weights = biomeWeightsAt(seed, x, y);
			const height = coarseHeightAt(seed, x, y, weights);
			if (height < seaLevel) continue;
			const river = Math.sqrt(riverDistanceSquared(waters, x, y));
			// 1 on a bank, 0 past 400 m from a river.
			const near = clamp01(1 - river / 400);
			const patch =
				0.55 + 0.45 * valueNoise(seed, layerPatch, x / 700, y / 700);
			// Altitude thins life: nothing above 600 m, half at 400 m.
			const cold = clamp01((600 - height) / 300);
			const cell = row * fieldSide + column;
			const share = (kind: FieldKind) => {
				const base = biomeBase[kind];
				return (
					weights[0] * base[0] +
					weights[1] * base[1] +
					weights[2] * base[2] +
					weights[3] * base[3]
				);
			};
			const put = (kind: FieldKind, factor: number) => {
				capacity[kind][cell] = Math.round(
					Math.min(maxCapacity, (share(kind) / 16) * factor * maxCapacity),
				);
			};
			put("game", patch * (0.55 + 0.45 * near) * cold);
			put("berries", patch * (0.7 + 0.3 * near) * cold);
			put("herbs", patch * (0.45 + 0.55 * near) * cold);
			put("wood", patch * (0.6 + 0.4 * near) * cold);
			put("stone", (0.5 + 0.5 * (1 - cold)) * (0.7 + 0.3 * patch));
			capacity.water[cell] = Math.round(near * maxCapacity);
		}
	return { seed, capacity };
}

/** The deficits left by what was taken, per kind and cell, and the step reached. */
export type FieldState = {
	fields: ResourceFields;
	step: number;
	deficit: Record<FieldKind, Uint16Array>;
	/** Cells that hold a deficit, per kind: the only ones a step has to visit. */
	stressed: Record<FieldKind, Set<number>>;
};

export function createFieldState(fields: ResourceFields): FieldState {
	return {
		fields,
		step: 0,
		deficit: Object.fromEntries(
			fieldKinds.map((kind) => [kind, new Uint16Array(fieldCells)]),
		) as Record<FieldKind, Uint16Array>,
		stressed: Object.fromEntries(
			fieldKinds.map((kind) => [kind, new Set<number>()]),
		) as Record<FieldKind, Set<number>>,
	};
}

/** What a cell offers now: capacity times the season, less the deficit. Water has no deficit. */
export function levelAt(state: FieldState, kind: FieldKind, cell: number) {
	const target =
		((state.fields.capacity[kind][cell] as number) *
			(seasonShare[kind][seasonOf(state.step)] as number)) >>
		4;
	return Math.max(0, target - (state.deficit[kind][cell] as number));
}

/** What a cell offers at best in the current season: the level with no deficit. */
export function targetAt(state: FieldState, kind: FieldKind, cell: number) {
	return (
		((state.fields.capacity[kind][cell] as number) *
			(seasonShare[kind][seasonOf(state.step)] as number)) >>
		4
	);
}

/** Take up to `amount` from a cell; returns what was really taken. Water is never used up. */
export function takeFrom(
	state: FieldState,
	kind: FieldKind,
	cell: number,
	amount: number,
) {
	if (kind === "water" || amount <= 0) return 0;
	const available = levelAt(state, kind, cell);
	const taken = Math.min(available, Math.round(amount));
	if (taken <= 0) return 0;
	const deficit = state.deficit[kind];
	deficit[cell] = (deficit[cell] as number) + taken;
	state.stressed[kind].add(cell);
	return taken;
}

/** One season: every cell with a deficit regrows a share of it (at least one unit), then the step advances. */
export function advanceFields(state: FieldState) {
	for (const kind of fieldKinds) {
		const set = state.stressed[kind];
		if (set.size === 0) continue;
		const deficit = state.deficit[kind];
		const rate = regrowth[kind];
		for (const cell of set) {
			const value = deficit[cell] as number;
			const next = value - Math.max(1, (value * rate) >> 6);
			if (next <= 0) {
				deficit[cell] = 0;
				set.delete(cell);
			} else deficit[cell] = next;
		}
	}
	state.step++;
}
