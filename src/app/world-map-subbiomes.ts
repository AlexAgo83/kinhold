// Which sub-biome stands where on the world map (docs/design/sub-biomes-map.md): the biome weights of the field and its
// relief feed the sub-biomes' own share functions, on a coarse grid (about 128 m), and the strongest one wins a cell.

import { seaLevel } from "../sim/world/island";
import { riverDistanceSquared, waterways } from "../sim/world/polylines";
import {
	badlandsShare,
	birchShare,
	bogShare,
	creekShare,
	darkShare,
	duneShare,
	floodShare,
	mesaShare,
	oasisShare,
	reedShare,
	screeShare,
	snowShare,
} from "../sim/world/sub-biome";
import { planMinX, planMinY } from "../sim/world/world-plan";
import { type SubBiomeId, subBiomeIds } from "../ui/sub-biome-legend";
import type { Field } from "./world-field";

/** The share a sub-biome needs, on its biome's weight, to colour a cell. */
const threshold = 0.4;
/** The spacing of the grid, in metres. */
const spacing = 128;

export type SubBiomeGrid = {
	/** Cells of the grid along a side, and the metres between two of them. */
	side: number;
	cell: number;
	/** 0 for none, else the index in `subBiomeIds` plus one. */
	ids: Uint8Array;
};

/** The sub-biome of each cell of a coarse grid over the field (none over the sea). A pure function of the field. */
export function subBiomeGrid(field: Field, seed: number): SubBiomeGrid {
	const step = Math.max(1, Math.round(spacing / field.cell));
	const side = Math.ceil(field.side / step);
	const ids = new Uint8Array(side * side);
	const waters = waterways(seed);
	const high = (column: number, row: number) =>
		field.metres[
			Math.min(field.side - 1, Math.max(0, row)) * field.side +
				Math.min(field.side - 1, Math.max(0, column))
		] ?? 0;
	for (let gy = 0; gy < side; gy++)
		for (let gx = 0; gx < side; gx++) {
			const column = gx * step;
			const row = gy * step;
			const height = high(column, row);
			if (height < seaLevel) continue;
			const x = planMinX + column * field.cell;
			const y = planMinY + row * field.cell;
			const weight = (k: number) =>
				(field.weights[(row * field.side + column) * 4 + k] ?? 0) / 255;
			const reach = step;
			const slope =
				Math.hypot(
					high(column + reach, row) - high(column - reach, row),
					high(column, row + reach) - high(column, row - reach),
				) /
				(2 * reach * field.cell);
			const ring =
				(high(column + 2 * step, row) +
					high(column - 2 * step, row) +
					high(column, row + 2 * step) +
					high(column, row - 2 * step)) /
				4;
			const crest = height - ring;
			const above = height - seaLevel;
			const lantern = weight(0);
			const salt = weight(1);
			const ochre = weight(2);
			const thistle = weight(3);
			const river = Math.sqrt(riverDistanceSquared(waters, x, y));
			const scores: Record<SubBiomeId, number> = {
				snow: lantern * snowShare(seed, x, y, height, crest),
				scree: lantern * screeShare(slope, crest),
				bog: lantern * bogShare(slope, crest),
				dark: lantern * darkShare(height),
				badlands: ochre * badlandsShare(slope),
				mesa: ochre * mesaShare(slope, crest),
				oasis: ochre * oasisShare(river, crest),
				dune: salt * duneShare(seed, x, y, above),
				reed: salt * reedShare(river),
				creek: salt * creekShare(seed, x, y, above),
				flood: thistle * floodShare(river, crest),
				birch: thistle * birchShare(seed, x, y, crest),
			};
			let best = 0;
			let bestScore = threshold;
			subBiomeIds.forEach((id, k) => {
				// The wide default of a biome (dark pines) gives way to any rarer sub-biome beside it.
				const score = scores[id] * (id === "dark" ? 0.8 : 1);
				if (score > bestScore) {
					bestScore = score;
					best = k + 1;
				}
			});
			ids[gy * side + gx] = best;
		}
	return { side, cell: step * field.cell, ids };
}
