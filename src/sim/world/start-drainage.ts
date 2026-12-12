import { thistlewake } from "./biome-thistlewake";
import { biomeWeightsAt, coarseHeightAt } from "./coarse-field";
import { carveNetwork, type Network } from "./erosion";
import { fractalNoise } from "./noise";
import { startValley } from "./start-river";
import { biomeIds } from "./world-plan";

/**
 * The ravines of the generated start area, carved by the water that runs over it (M-2035) instead of
 * drawn by a noise. Once per seed, the ground of the hill country around the ford is sampled on a fixed
 * 32 m grid (the coarse field, then the Thistlewake slow relief as the tiles see it), its pits are filled
 * so every cell drains to the edge, and each cell passes its water to its lowest neighbour of eight (D8).
 * The water a cell gathers is how deep the ravine through it is cut: a ravine forms where enough of the
 * hills drains through one line, deepens downstream and branches upstream, as a gully network does. The
 * grid is fixed in the world, so two tiles that share an edge read the same ravines.
 */

/** The grid: 32 m cells, the lattice of the tiles, from -1024 to 3072 m on both axes (around the ford). */
const cell = 32;
const first = -1024;
const side = 129;
/**
 * The ravines are drawn into a finer grid the 2 m samples read: a ravine cut only at the 32 m lattice
 * points drew stairs along every diagonal.
 */
const fine = 8;
const fineSide = ((side - 1) * cell) / fine + 1;
const grid = { first, cell: fine, side: fineSide };
/** The ravines: they form where 24 cells of 32 m drain through one line, and cut up to 9 m deep. */
const ravines: Network = {
	water: 24,
	depthPerRoot: 1.1,
	deepest: 9,
	convergence: 1.6,
	flooded: 0.5,
	floodFade: 2,
	edgeFade: 8,
	headWidth: 10,
	widthPerRoot: 1.6,
	widest: 30,
	meander: 0,
};
/**
 * The gullies between the ravines (M-2056): on a 16 m grid, where about a fifth of a hectare drains through
 * one line, a metre or two deep, their nodes moved off the grid.
 */
const gullyCell = 16;
const gullySide = ((side - 1) * cell) / gullyCell + 1;
const ratio16 = gullyCell / fine;
const gullyNet: Network = {
	water: 6,
	depthPerRoot: 0.7,
	deepest: 2.5,
	convergence: 1.6,
	flooded: 0.4,
	floodFade: 1,
	edgeFade: 16,
	headWidth: 5,
	widthPerRoot: 0.9,
	widest: 12,
	meander: 5,
};
/** The roll of the ground the gullies' water runs over: wavelength and swing in metres, and its hash layer.
 * On an even slope the water ran down parallel lines; the roll gathers it into branches. */
const rollScale = 48;
const rollSwing = 2;
const layerRoll = 61;

const thistleIndex = biomeIds.indexOf("thistlewake");
const cache = new Map<number, Float64Array>();

/** Whether a box can touch any point of the ravine grid. */
export function ravineGridTouches(
	minX: number,
	minY: number,
	maxX: number,
	maxY: number,
): boolean {
	const last = first + (fineSide - 1) * fine;
	return (
		minX < last + fine &&
		minY < last + fine &&
		maxX > first - fine &&
		maxY > first - fine
	);
}

/** The ravines of a seed on the fine grid, in metres of depth (cached: one build per seed). */
export function ravineField(seed: number): Float64Array {
	const known = cache.get(seed);
	if (known) return known;
	const field = build(seed);
	if (cache.size >= 4) cache.delete(cache.keys().next().value as number);
	cache.set(seed, field);
	return field;
}

/** How deep the ravines cut at a point, in metres: 0 off the grid. A bilinear read of the fine grid. */
export function ravineAt(field: Float64Array, x: number, y: number): number {
	const u = (x - first) / fine;
	const v = (y - first) / fine;
	if (!(u >= 0 && v >= 0 && u < fineSide - 1 && v < fineSide - 1)) return 0;
	const column = Math.floor(u);
	const row = Math.floor(v);
	const fu = u - column;
	const fv = v - row;
	const at = row * fineSide + column;
	const a = field[at] as number;
	const b = field[at + 1] as number;
	const c = field[at + fineSide] as number;
	const d = field[at + fineSide + 1] as number;
	return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv;
}

/**
 * Whether any ravine cuts the square from (x, y) to (x + size, y + size): the fine points a bilinear read
 * of that square touches, one fine cell beyond each side, are looked at.
 */
export function ravineWithin(
	field: Float64Array,
	x: number,
	y: number,
	size: number,
): boolean {
	const firstU = Math.max(0, Math.floor((x - first) / fine));
	const firstV = Math.max(0, Math.floor((y - first) / fine));
	const lastU = Math.min(fineSide - 1, Math.ceil((x + size - first) / fine));
	const lastV = Math.min(fineSide - 1, Math.ceil((y + size - first) / fine));
	for (let v = firstV; v <= lastV; v++)
		for (let u = firstU; u <= lastU; u++)
			if ((field[v * fineSide + u] as number) > 0) return true;
	return false;
}

function build(seed: number): Float64Array {
	const count = side * side;
	const height = new Float64Array(count);
	for (let row = 0; row < side; row++)
		for (let column = 0; column < side; column++) {
			const x = first + column * cell;
			const y = first + row * cell;
			const weights = biomeWeightsAt(seed, x, y);
			const weight = weights[thistleIndex] as number;
			const mask = thistlewake.mask(seed, x, y);
			const relief =
				weight > 0
					? weight *
						(thistlewake.relief?.(seed, x, y, mask) ?? 0) *
						startValley(seed, x, y)
					: 0;
			height[row * side + column] =
				coarseHeightAt(seed, x, y, weights) + relief;
		}
	const field = new Float64Array(fineSide * fineSide);
	carveNetwork(seed, height, side, cell, ravines, grid, field);
	gullies(seed, height, field);
	return field;
}

/** The gullies: the 32 m ground read on the 16 m grid, less the ravines already cut, with a roll. */
function gullies(seed: number, height: Float64Array, field: Float64Array) {
	const ratio = cell / gullyCell;
	const ground = new Float64Array(gullySide * gullySide);
	for (let v = 0; v < gullySide; v++) {
		const row = Math.min(Math.floor(v / ratio), side - 2);
		const fv = v / ratio - row;
		for (let u = 0; u < gullySide; u++) {
			const column = Math.min(Math.floor(u / ratio), side - 2);
			const fu = u / ratio - column;
			const at = row * side + column;
			const a = height[at] as number;
			const b = height[at + 1] as number;
			const c = height[at + side] as number;
			const d = height[at + side + 1] as number;
			const x = first + u * gullyCell;
			const y = first + v * gullyCell;
			ground[v * gullySide + u] =
				(a + (b - a) * fu) * (1 - fv) +
				(c + (d - c) * fu) * fv -
				// The 16 m points are fine points: ravineAt there is the fine value (0 on the last row and column).
				(u < gullySide - 1 && v < gullySide - 1
					? (field[v * ratio16 * fineSide + u * ratio16] as number)
					: 0) +
				(2 * fractalNoise(seed, layerRoll, x / rollScale, y / rollScale, 2) -
					1) *
					rollSwing;
		}
	}
	carveNetwork(seed, ground, gullySide, gullyCell, gullyNet, grid, field);
}
