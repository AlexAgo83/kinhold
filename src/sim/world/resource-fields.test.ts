import { beforeAll, describe, expect, it } from "vitest";
import {
	advanceFields,
	createFieldState,
	fieldCells,
	fieldSide,
	levelAt,
	resourceFields,
	seasonOf,
	stepsPerYear,
	takeFrom,
	yearOf,
} from "./resource-fields";

const seed = 11;
let fields: ReturnType<typeof resourceFields>;
beforeAll(() => {
	fields = resourceFields(seed, { column: 96, row: 96, size: 64 });
});

const richest = (kind: "game" | "berries" | "herbs" | "wood") => {
	const capacity = fields.capacity[kind];
	let best = 0;
	for (let cell = 1; cell < fieldCells; cell++)
		if ((capacity[cell] as number) > (capacity[best] as number)) best = cell;
	return best;
};

describe("resource fields", () => {
	it("covers the plan with a cell array per field and lives somewhere", () => {
		expect(fields.capacity.game.length).toBe(fieldSide * fieldSide);
		expect(Math.max(...fields.capacity.game)).toBeGreaterThan(0);
		expect(fields.capacity.game[0]).toBe(0);
	});

	it("shows the seasons: berries peak in autumn and are gone in winter", () => {
		const cell = richest("berries");
		const state = createFieldState(fields);
		const level = [0, 1, 2, 3].map((step) => {
			state.step = step;
			return levelAt(state, "berries", cell);
		});
		expect(level[2]).toBeGreaterThan(level[1] as number);
		expect(level[1]).toBeGreaterThan(level[0] as number);
		expect(level[3]).toBe(0);
	});

	it("regrows a depleted cell over a year", () => {
		const cell = richest("game");
		const state = createFieldState(fields);
		const full = levelAt(state, "game", cell);
		takeFrom(state, "game", cell, full);
		expect(levelAt(state, "game", cell)).toBe(0);
		for (let step = 0; step < stepsPerYear; step++) advanceFields(state);
		state.step -= stepsPerYear;
		expect(levelAt(state, "game", cell)).toBeGreaterThan(full * 0.6);
		for (let step = 0; step < 6 * stepsPerYear; step++) advanceFields(state);
		state.step -= 6 * stepsPerYear;
		expect(levelAt(state, "game", cell)).toBe(full);
	});

	it("never takes more than a cell offers, and never uses up water", () => {
		const cell = richest("herbs");
		const state = createFieldState(fields);
		const offer = levelAt(state, "herbs", cell);
		expect(takeFrom(state, "herbs", cell, offer * 3)).toBe(offer);
		expect(takeFrom(state, "herbs", cell, 10)).toBe(0);
		expect(takeFrom(state, "water", cell, 10)).toBe(0);
	});

	it("counts seasons and years", () => {
		expect(seasonOf(5)).toBe(1);
		expect(yearOf(4000)).toBe(1000);
	});
});
