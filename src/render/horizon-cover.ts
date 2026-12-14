/**
 * Which cells of the horizon the detailed tiles already draw (M-2306). The horizon is one regular grid of cells, six
 * indices each in row order; a cell lying wholly inside a ready tile is covered by the tile's own ground, so its
 * triangles are left out and nothing is drawn twice. Pure functions, so the coverage is tested without a scene.
 */

export type Grid = {
	/** World position of the grid's first vertex, and the metres between two vertices. */
	minX: number;
	minZ: number;
	step: number;
	/** Cells along a side. */
	segments: number;
};

/** A ready detailed tile as the square of ground it draws: its corner and its side, in world metres. */
export type CoveredTile = { minX: number; minZ: number; size: number };

/** 1 for each cell (row by row) lying wholly inside a ready tile, 0 for the others. */
export function coveredCells(grid: Grid, tiles: readonly CoveredTile[]) {
	const hidden = new Uint8Array(grid.segments * grid.segments);
	const slack = 1e-6;
	for (const tile of tiles) {
		const first = (world: number, min: number) =>
			Math.max(0, Math.ceil((world - min) / grid.step - slack));
		const last = (world: number, min: number) =>
			Math.min(grid.segments, Math.floor((world - min) / grid.step + slack));
		const column0 = first(tile.minX, grid.minX);
		const row0 = first(tile.minZ, grid.minZ);
		// A cell [c, c + 1] lies inside when c + 1 is at most the tile's far edge.
		const column1 = last(tile.minX + tile.size, grid.minX);
		const row1 = last(tile.minZ + tile.size, grid.minZ);
		for (let row = row0; row < row1; row++)
			for (let column = column0; column < column1; column++)
				hidden[row * grid.segments + column] = 1;
	}
	return hidden;
}

/** The index list without the triangles of the hidden cells (six indices a cell, in cell order). */
export function visibleIndices(
	full: ArrayLike<number>,
	hidden: Uint8Array,
): Uint32Array {
	let kept = 0;
	for (let cell = 0; cell < hidden.length; cell++) if (!hidden[cell]) kept++;
	const out = new Uint32Array(kept * 6);
	let at = 0;
	for (let cell = 0; cell < hidden.length; cell++) {
		if (hidden[cell]) continue;
		for (let k = 0; k < 6; k++) out[at++] = full[cell * 6 + k] as number;
	}
	return out;
}
