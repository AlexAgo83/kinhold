import { beforeAll, describe, expect, it } from "vitest";
import { waterways } from "./polylines";
import {
	advanceFields,
	createFieldState,
	fieldCells,
	fieldKinds,
	resourceFields,
	stepsPerYear,
	takeFrom,
} from "./resource-fields";

const PINNED = -1285508275;

const area = { column: 100, row: 100, size: 48 };

describe("resource fields over a whole history", () => {
	// The rivers of the seed are built once and shared: the area below then measures the fields alone.
	beforeAll(() => {
		waterways(11);
	});

	it("builds a area of seed 11 to a pinned checksum", () => {
		const t0 = performance.now();
		const fields = resourceFields(11, area);
		const build = performance.now() - t0;
		let sum = 0;
		for (const kind of fieldKinds)
			for (let cell = 0; cell < fieldCells; cell++)
				sum =
					(Math.imul(sum, 31) + (fields.capacity[kind][cell] as number)) | 0;
		console.log(
			`CHECK resource-fields area of ${area.size * area.size} cells ${build.toFixed(0)} ms, checksum ${sum}`,
		);
		expect(sum).toBe(PINNED);
	});

	it("steps 1000 years with hunting pressure on a few cells", () => {
		const fields = resourceFields(11, area);
		const state = createFieldState(fields);
		const cells: number[] = [];
		for (let cell = 0; cell < fieldCells && cells.length < 40; cell++)
			if ((fields.capacity.game[cell] as number) > 0 && cell % 7 === 0)
				cells.push(cell);
		const t0 = performance.now();
		for (let step = 0; step < 1000 * stepsPerYear; step++) {
			for (const cell of cells) takeFrom(state, "game", cell, 400);
			advanceFields(state);
		}
		const run = performance.now() - t0;
		console.log(
			`CHECK resource-fields 4000 steps, ${cells.length} cells under pressure: ${run.toFixed(1)} ms`,
		);
		expect(cells.length).toBeGreaterThan(0);
		expect(state.step).toBe(4000);
		expect(run).toBeLessThan(1000);
	});
});
