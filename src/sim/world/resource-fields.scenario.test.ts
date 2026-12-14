import { describe, expect, it } from "vitest";
import {
	advanceFields,
	createFieldState,
	fieldCells,
	fieldKinds,
	resourceFields,
	stepsPerYear,
	takeFrom,
} from "./resource-fields";

const PINNED = -1861648612;

describe("resource fields over a whole history", () => {
	it("builds the capacities of seed 11 once, under a second, to a pinned checksum", () => {
		const t0 = performance.now();
		const fields = resourceFields(11);
		const build = performance.now() - t0;
		let sum = 0;
		for (const kind of fieldKinds)
			for (let cell = 0; cell < fieldCells; cell++)
				sum =
					(Math.imul(sum, 31) + (fields.capacity[kind][cell] as number)) | 0;
		console.log(
			`CHECK resource-fields build ${build.toFixed(0)} ms, checksum ${sum}`,
		);
		expect(sum).toBe(PINNED);
		expect(build).toBeLessThan(1000);
	});

	it("steps 1000 years with hunting pressure on a few cells", () => {
		const fields = resourceFields(11);
		const state = createFieldState(fields);
		const cells: number[] = [];
		for (let cell = 0; cell < fieldCells && cells.length < 40; cell += 97)
			if ((fields.capacity.game[cell] as number) > 0) cells.push(cell);
		const t0 = performance.now();
		for (let step = 0; step < 1000 * stepsPerYear; step++) {
			for (const cell of cells) takeFrom(state, "game", cell, 400);
			advanceFields(state);
		}
		const run = performance.now() - t0;
		console.log(
			`CHECK resource-fields 4000 steps, ${cells.length} cells under pressure: ${run.toFixed(1)} ms`,
		);
		expect(state.step).toBe(4000);
		expect(run).toBeLessThan(1000);
	});
});
