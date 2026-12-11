import { thistlewake } from "./biome-thistlewake";
import { biomeWeightsAt, coarseHeightAt } from "./coarse-field";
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
/** Cells that gather less water than this cut no ravine; the depth grows with the root of the water. */
const water = 24;
const depthPerRoot = 1.1;
const deepest = 9;
/** How much more water than its neighbours on the average a ravine cell gathers, and how deep a pit filled
 * over a cell may be (metres) for it still to cut one. */
const convergence = 1.6;
const flooded = 0.5;
/** Over how many metres of filling the cut of a ravine crossing a pit fades out. */
const floodFade = 2;
/** Over how many cells from the edge of the grid the ravines fade out, so its border draws no line. */
const edgeFade = 8;
/**
 * The ravines are drawn into a finer grid the 2 m samples read: a ravine cut only at the 32 m lattice
 * points drew stairs along every diagonal. Its cell in metres, its side, and the half width of a ravine
 * at the head and how much it widens with the root of the water, in metres.
 */
const fine = 8;
const fineSide = ((side - 1) * cell) / fine + 1;
const headWidth = 10;
const widthPerRoot = 1.6;
const widest = 30;

const thistleIndex = biomeIds.indexOf("thistlewake");
const cache = new Map<number, Float64Array>();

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
	const filled = fill(height);
	const { gathered, target } = accumulate(filled);
	// A ravine forms only where the water converges: on an even slope or a filled flat D8 sends it down in
	// straight parallel lines, which cut stripes. A ravine cell gathers clearly more than its neighbours on
	// the average (along a ravine two of the eight carry about as much, the slopes beside it little), and
	// stands on ground the pit filling left as it was. Such cells start the ravines.
	const ravine = new Uint8Array(count);
	for (let row = 1; row < side - 1; row++)
		for (let column = 1; column < side - 1; column++) {
			const at = row * side + column;
			const flow = gathered[at] as number;
			if (flow < water) continue;
			if ((filled[at] as number) - (height[at] as number) > flooded) continue;
			let around = 0;
			for (const [dr, dc] of steps)
				around += gathered[at + dr * side + dc] as number;
			if (flow >= convergence * (around / 8)) ravine[at] = 1;
		}
	// Once begun, a ravine follows its water down to the edge, across the filled pits its water crosses
	// too: a ravine cut only where the convergence test holds broke into short pieces.
	for (let start = 0; start < count; start++) {
		if (!ravine[start]) continue;
		let at = target[start] as number;
		while (at >= 0 && !ravine[at]) {
			ravine[at] = 1;
			at = target[at] as number;
		}
	}
	// The main branch upstream of each cell: the neighbour that sends it the most water.
	const upstream = new Int32Array(count).fill(-1);
	for (let at = 0; at < count; at++) {
		const down = target[at] as number;
		if (down < 0 || !ravine[at]) continue;
		const known = upstream[down] as number;
		if (known < 0 || (gathered[at] as number) > (gathered[known] as number))
			upstream[down] = at;
	}
	const field = new Float64Array(fineSide * fineSide);
	const point = (at: number): [number, number] => {
		const row = Math.floor(at / side);
		return [(at - row * side) * cell, row * cell];
	};
	// Each ravine cell joins the cell it drains into. The joints are rounded by moving each node a quarter of
	// the way towards its neighbours along the ravine, so a run of D8 steps reads as a curve, not as stairs.
	const smoothed = (at: number): [number, number] => {
		const [x, y] = point(at);
		const down = target[at] as number;
		const up = upstream[at] as number;
		const [dx, dy] = down >= 0 ? point(down) : [x, y];
		const [ux, uy] = up >= 0 ? point(up) : [x, y];
		return [(2 * x + dx + ux) / 4, (2 * y + dy + uy) / 4];
	};
	// Across a filled pit D8 only follows the hair of slope the filling adds, in straight lines to the outlet:
	// the cut fades out where the pit was filled deep, so a ravine crosses a shallow hollow but draws no line
	// over a wide flat.
	const dry = (at: number) =>
		Math.max(
			0,
			1 - ((filled[at] as number) - (height[at] as number)) / floodFade,
		);
	for (let at = 0; at < count; at++) {
		const flow = gathered[at] as number;
		const down = target[at] as number;
		if (!ravine[at] || down < 0) continue;
		const row = Math.floor(at / side);
		const column = at - row * side;
		const edge = Math.min(row, column, side - 1 - row, side - 1 - column);
		const fade = Math.min(edge / edgeFade, 1);
		const mask = thistlewake.mask(
			seed,
			first + column * cell,
			first + row * cell,
		);
		const depth =
			Math.min(depthPerRoot * Math.sqrt(flow - water), deepest) *
			mask *
			fade *
			dry(at);
		if (depth <= 0) continue;
		const width = Math.min(headWidth + widthPerRoot * Math.sqrt(flow), widest);
		const downFlow = gathered[down] as number;
		const downDepth =
			Math.min(depthPerRoot * Math.sqrt(downFlow - water), deepest) *
			mask *
			fade *
			dry(down);
		stroke(field, smoothed(at), smoothed(down), depth, downDepth, width);
	}
	return field;
}

/** Cuts one ravine segment into the fine grid: a rounded trough, its depth eased from one end to the other. */
function stroke(
	field: Float64Array,
	[ax, ay]: [number, number],
	[bx, by]: [number, number],
	depthA: number,
	depthB: number,
	width: number,
) {
	const minU = Math.max(0, Math.floor((Math.min(ax, bx) - width) / fine));
	const maxU = Math.min(
		fineSide - 1,
		Math.ceil((Math.max(ax, bx) + width) / fine),
	);
	const minV = Math.max(0, Math.floor((Math.min(ay, by) - width) / fine));
	const maxV = Math.min(
		fineSide - 1,
		Math.ceil((Math.max(ay, by) + width) / fine),
	);
	const ex = bx - ax;
	const ey = by - ay;
	const length = ex * ex + ey * ey;
	for (let v = minV; v <= maxV; v++)
		for (let u = minU; u <= maxU; u++) {
			const px = u * fine - ax;
			const py = v * fine - ay;
			const t =
				length > 0 ? Math.min(1, Math.max(0, (px * ex + py * ey) / length)) : 0;
			const qx = px - t * ex;
			const qy = py - t * ey;
			const share = 1 - (qx * qx + qy * qy) / (width * width);
			if (share <= 0) continue;
			const cut = (depthA + (depthB - depthA) * t) * share * share;
			const at = v * fineSide + u;
			if (cut > (field[at] as number)) field[at] = cut;
		}
}

/** The eight neighbours of a cell, as row and column steps. */
const steps = [
	[-1, -1],
	[-1, 0],
	[-1, 1],
	[0, -1],
	[0, 1],
	[1, -1],
	[1, 0],
	[1, 1],
] as const;

/**
 * Priority-flood: the heights raised just enough that every cell has a way down to the edge of the grid,
 * each by a hair above the cell it drains into, so no cell is flat and D8 always finds a lower neighbour.
 */
function fill(height: Float64Array): Float64Array {
	const filled = Float64Array.from(height);
	const done = new Uint8Array(height.length);
	const heap = new Heap(filled);
	for (let row = 0; row < side; row++)
		for (let column = 0; column < side; column++)
			if (
				row === 0 ||
				column === 0 ||
				row === side - 1 ||
				column === side - 1
			) {
				const at = row * side + column;
				done[at] = 1;
				heap.push(at);
			}
	while (heap.size > 0) {
		const at = heap.pop();
		const row = Math.floor(at / side);
		const column = at - row * side;
		for (const [dr, dc] of steps) {
			const r = row + dr;
			const c = column + dc;
			if (r < 0 || c < 0 || r >= side || c >= side) continue;
			const next = r * side + c;
			if (done[next]) continue;
			done[next] = 1;
			const floor = (filled[at] as number) + 1e-3;
			if ((filled[next] as number) < floor) filled[next] = floor;
			heap.push(next);
		}
	}
	return filled;
}

/**
 * The cells (counting itself) whose water passes through each cell, by D8 on the filled heights, and the
 * cell each one drains into (-1 on the edge).
 */
function accumulate(filled: Float64Array): {
	gathered: Float64Array;
	target: Int32Array;
} {
	const count = filled.length;
	const gathered = new Float64Array(count).fill(1);
	const targets = new Int32Array(count).fill(-1);
	const order = Array.from({ length: count }, (_, at) => at).sort(
		(a, b) => (filled[b] as number) - (filled[a] as number) || a - b,
	);
	for (const at of order) {
		const row = Math.floor(at / side);
		const column = at - row * side;
		let steepest = 0;
		let target = -1;
		for (const [dr, dc] of steps) {
			const r = row + dr;
			const c = column + dc;
			if (r < 0 || c < 0 || r >= side || c >= side) continue;
			const next = r * side + c;
			// A diagonal neighbour is farther: compare the drop per metre.
			const slope =
				((filled[at] as number) - (filled[next] as number)) /
				(dr !== 0 && dc !== 0 ? Math.SQRT2 : 1);
			if (slope > steepest) {
				steepest = slope;
				target = next;
			}
		}
		targets[at] = target;
		if (target >= 0)
			gathered[target] =
				(gathered[target] as number) + (gathered[at] as number);
	}
	return { gathered, target: targets };
}

/** A binary min-heap of cell indices keyed by a height array; ties go to the lower index. */
class Heap {
	private readonly items: number[] = [];
	constructor(private readonly key: Float64Array) {}
	get size() {
		return this.items.length;
	}
	private less(a: number, b: number) {
		const ka = this.key[a] as number;
		const kb = this.key[b] as number;
		return ka < kb || (ka === kb && a < b);
	}
	push(value: number) {
		const items = this.items;
		items.push(value);
		let at = items.length - 1;
		while (at > 0) {
			const parent = (at - 1) >> 1;
			if (!this.less(items[at] as number, items[parent] as number)) break;
			[items[at], items[parent]] = [
				items[parent] as number,
				items[at] as number,
			];
			at = parent;
		}
	}
	pop(): number {
		const items = this.items;
		const top = items[0] as number;
		const last = items.pop() as number;
		if (items.length > 0) {
			items[0] = last;
			let at = 0;
			for (;;) {
				const left = at * 2 + 1;
				const right = left + 1;
				let smallest = at;
				if (
					left < items.length &&
					this.less(items[left] as number, items[smallest] as number)
				)
					smallest = left;
				if (
					right < items.length &&
					this.less(items[right] as number, items[smallest] as number)
				)
					smallest = right;
				if (smallest === at) break;
				[items[at], items[smallest]] = [
					items[smallest] as number,
					items[at] as number,
				];
				at = smallest;
			}
		}
		return top;
	}
}
