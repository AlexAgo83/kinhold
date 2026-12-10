// The pure side of the World tab's Checksum and Seams layers: what is read of one generated tile, the bounded
// window of tiles the tab computes, and how neighbouring tiles are compared along their shared edge.
import { checksum } from "../sim/world/checksum";
import { generateTile } from "../sim/world/tile-field";
import { broad, isBaked, tileSize } from "./world-map";

/** One side of a tile: its heights and its RGBA ground, row or column by row or column. */
export type Edge = { heights: Uint16Array; ground: Uint8Array };

/** What the tab keeps of a generated tile: the two checksums and the four edges, not the tile itself. */
export type TileInfo = {
	heights: number;
	ground: number;
	/** The relief the Tile relief layer draws: every other sample of the heights, so 257 per side at 4 m. */
	relief: Uint16Array;
	west: Edge;
	east: Edge;
	south: Edge;
	north: Edge;
};

export type Tile = { tx: number; ty: number };

/** Every second sample, in both directions, of a tile's heights (row 0 south, as the generator lays them out). */
function thin(heights: Uint16Array, grid: number): Uint16Array {
	const count = Math.ceil(grid / 2);
	const out = new Uint16Array(count * count);
	for (let row = 0; row < count; row++)
		for (let column = 0; column < count; column++)
			out[row * count + column] = heights[
				row * 2 * grid + column * 2
			] as number;
	return out;
}

/** Tiles each side of the centre in the computed window: 5 x 5 is 25 tiles, a few seconds in a worker. */
const windowRadius = 2;

export const tileKey = (seed: number, tx: number, ty: number) =>
	`${seed}|${tx}|${ty}`;

/** An edge, as its own arrays: `at` gives the sample index of the i-th point along the edge. */
function edgeOf(
	tile: { heights: Uint16Array; pixels: Uint8Array },
	grid: number,
	at: (index: number) => number,
): Edge {
	const heights = new Uint16Array(grid);
	const ground = new Uint8Array(grid * 4);
	for (let index = 0; index < grid; index++) {
		const sample = at(index);
		heights[index] = tile.heights[sample] as number;
		for (let channel = 0; channel < 4; channel++)
			ground[index * 4 + channel] = tile.pixels[sample * 4 + channel] as number;
	}
	return { heights, ground };
}

/**
 * Generate one real tile (2 m spacing) and keep its checksums and edges. Row 0 is the south edge and
 * column 0 the west edge, as the generator lays a tile out. `spacing` only serves the fast tests.
 */
export function tileInfo(
	seed: number,
	tx: number,
	ty: number,
	spacing?: number,
): TileInfo {
	const tile = generateTile(seed, tx, ty, spacing);
	const grid = Math.round(Math.sqrt(tile.heights.length));
	const last = grid - 1;
	return {
		heights: checksum(tile.heights),
		ground: checksum(tile.pixels),
		relief: thin(tile.heights, grid),
		west: edgeOf(tile, grid, (index) => index * grid),
		east: edgeOf(tile, grid, (index) => index * grid + last),
		south: edgeOf(tile, grid, (index) => index),
		north: edgeOf(tile, grid, (index) => last * grid + index),
	};
}

/** The tiles of the window around `centre`, nearest first, clipped to the Broad. */
export function windowTiles(centre: Tile, radius = windowRadius): Tile[] {
	const lowX = broad.minX / tileSize;
	const highX = broad.maxX / tileSize - 1;
	const lowY = broad.minY / tileSize;
	const highY = broad.maxY / tileSize - 1;
	const tiles: Tile[] = [];
	for (let dy = -radius; dy <= radius; dy++)
		for (let dx = -radius; dx <= radius; dx++) {
			const tx = centre.tx + dx;
			const ty = centre.ty + dy;
			if (tx >= lowX && tx <= highX && ty >= lowY && ty <= highY)
				tiles.push({ tx, ty });
		}
	return tiles.sort(
		(a, b) =>
			(a.tx - centre.tx) ** 2 +
			(a.ty - centre.ty) ** 2 -
			((b.tx - centre.tx) ** 2 + (b.ty - centre.ty) ** 2),
	);
}

/** The tiles of a window that are generated: a baked tile is read from its files, not generated. */
export const generatedTiles = (tiles: readonly Tile[]) =>
	tiles.filter(({ tx, ty }) => !isBaked(tx, ty));

/** Whether two edges are the same bytes, heights and ground. */
export function sameEdge(a: Edge, b: Edge): boolean {
	if (a.heights.length !== b.heights.length) return false;
	for (let index = 0; index < a.heights.length; index++)
		if (a.heights[index] !== b.heights[index]) return false;
	for (let index = 0; index < a.ground.length; index++)
		if (a.ground[index] !== b.ground[index]) return false;
	return true;
}

/** A seam: the shared edge of two neighbouring tiles, as a segment in metres. */
export type Seam = {
	from: { x: number; y: number };
	to: { x: number; y: number };
	/** `same` and `differs` compare two generated tiles; `baked` is a generated tile next to a baked one. */
	state: "same" | "differs" | "baked";
};

/**
 * The seams of a window: every shared edge that touches at least one computed tile. Two computed
 * tiles are compared; a computed tile beside a baked one is marked as the baked border and not
 * compared, since the baked tile's edge is not read here.
 */
export function seamsOf(
	infos: ReadonlyMap<string, TileInfo>,
	seed: number,
	tiles: readonly Tile[],
): Seam[] {
	const seams: Seam[] = [];
	const info = (tx: number, ty: number) => infos.get(tileKey(seed, tx, ty));
	for (const { tx, ty } of tiles) {
		const here = info(tx, ty);
		if (!here) continue;
		const x0 = tx * tileSize;
		const y0 = ty * tileSize;
		const sides = [
			{
				next: { tx: tx + 1, ty },
				mine: here.east,
				theirs: (other: TileInfo) => other.west,
				from: { x: x0 + tileSize, y: y0 },
				to: { x: x0 + tileSize, y: y0 + tileSize },
			},
			{
				next: { tx, ty: ty + 1 },
				mine: here.north,
				theirs: (other: TileInfo) => other.south,
				from: { x: x0, y: y0 + tileSize },
				to: { x: x0 + tileSize, y: y0 + tileSize },
			},
		];
		for (const side of sides) {
			const other = info(side.next.tx, side.next.ty);
			if (other)
				seams.push({
					from: side.from,
					to: side.to,
					state: sameEdge(side.mine, side.theirs(other)) ? "same" : "differs",
				});
			else if (isBaked(side.next.tx, side.next.ty))
				seams.push({ from: side.from, to: side.to, state: "baked" });
		}
		// The two sides this tile does not own: a baked neighbour to the west or the south.
		if (isBaked(tx - 1, ty))
			seams.push({
				from: { x: x0, y: y0 },
				to: { x: x0, y: y0 + tileSize },
				state: "baked",
			});
		if (isBaked(tx, ty - 1))
			seams.push({
				from: { x: x0, y: y0 },
				to: { x: x0 + tileSize, y: y0 },
				state: "baked",
			});
	}
	return seams;
}

/** The checksum as the eight hex digits the tests pin. */
export const hex = (value: number) => value.toString(16).padStart(8, "0");

/** A translucent tile colour that follows the checksum: equal tiles share it, any change moves it. */
export function checksumColour(value: number, dusk: boolean): string {
	return `hsl(${value % 360} 65% ${dusk ? 48 : 58}% / 0.6)`;
}
