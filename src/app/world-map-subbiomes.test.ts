import { beforeAll, expect, test } from "vitest";
import { waterways } from "../sim/world/polylines";
import { subBiomeIds } from "../ui/sub-biome-legend";
import type { Field } from "./world-field";
import { subBiomeGrid } from "./world-map-subbiomes";

// The rivers of seed 11 are built once, here, not inside the first timed test.
beforeAll(() => {
	waterways(11);
});

/** A flat field of `metres` high ground, wholly one biome. */
function flat(metres: number, biome: number): Field {
	const side = 24;
	const weights = new Uint8Array(side * side * 4);
	for (let i = 0; i < side * side; i++) weights[i * 4 + biome] = 255;
	return {
		seed: 11,
		stride: 4,
		side,
		cell: 128,
		metres: new Float32Array(side * side).fill(metres),
		weights,
	};
}

test("flat high Lanternfell is snow, and the sea has no sub-biome", () => {
	const high = subBiomeGrid(flat(700, 0), 11);
	expect(subBiomeIds[(high.ids[5 * high.side + 5] as number) - 1]).toBe("snow");
	const sea = subBiomeGrid(flat(-90, 0), 11);
	expect(sea.ids.every((id) => id === 0)).toBe(true);
});

test("each biome only gets its own sub-biomes", () => {
	const own: Record<number, string[]> = {
		0: ["snow", "scree", "bog", "dark"],
		1: ["dune", "reed", "creek"],
		2: ["badlands", "mesa", "oasis"],
		3: ["flood", "birch"],
	};
	for (const [biome, allowed] of Object.entries(own)) {
		const grid = subBiomeGrid(flat(60, Number(biome)), 11);
		for (const id of grid.ids)
			if (id > 0) expect(allowed).toContain(subBiomeIds[id - 1]);
	}
});
