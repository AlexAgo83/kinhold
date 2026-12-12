import { thistlewake } from "./biome-thistlewake";
import { hashUnit } from "./hash";

/**
 * Water-carved channel networks on a grid of heights (M-2035, generalised by M-2056): the pits are filled
 * so every cell drains to the edge, each cell passes its water to its lowest neighbour of eight (D8), and a
 * channel is cut where the water gathered converges, deeper with its root, as a rounded trough drawn
 * between the nodes into a finer grid of cuts. start-drainage.ts runs it twice over the start hills: the
 * ravines on the 32 m lattice, then the gullies between them on a 16 m grid, every 30 to 60 m as the baked
 * hills have them.
 */

/** The grid of cuts the channels are drawn into: its first coordinate (both axes), cell and side. */
export type FineGrid = { first: number; cell: number; side: number };

/** How a network is cut. */
export type Network = {
	/** Cells that gather less water than this cut nothing; then the depth grows with the root of the water. */
	water: number;
	depthPerRoot: number;
	deepest: number;
	/** How much more water than its neighbours on the average a channel cell gathers. */
	convergence: number;
	/** How deep a pit filled over a cell may be for it still to start a channel, and over how many metres
	 * of filling the cut of a channel crossing a pit fades out. */
	flooded: number;
	floodFade: number;
	/** Over how many cells from the edge of the grid the channels fade out. */
	edgeFade: number;
	/** The half width of a channel at its head and how much it widens with the root of the water, in metres. */
	headWidth: number;
	widthPerRoot: number;
	widest: number;
	/** How far a node strays from its cell's corner, in metres: D8 steps on a fine grid read as a circuit
	 * board, straight runs at 0, 45 and 90 degrees. */
	meander: number;
};

const layerMeander = 60;

/** Cuts a network into `field`, keeping the deeper cut where two channels meet. */
export function carveNetwork(
	seed: number,
	height: Float64Array,
	side: number,
	cell: number,
	net: Network,
	grid: FineGrid,
	field: Float64Array,
) {
	const count = side * side;
	const { filled, order } = fill(height, side);
	const { gathered, target } = accumulate(filled, side, order);
	// A ravine forms only where the net.water converges: on an even slope or a filled flat D8 sends it down in
	// straight parallel lines, which cut stripes. A ravine cell gathers clearly more than its neighbours on
	// the average (along a ravine two of the eight carry about as much, the slopes beside it little), and
	// stands on ground the pit filling left as it was. Such cells start the ravines.
	const ravine = new Uint8Array(count);
	for (let row = 1; row < side - 1; row++)
		for (let column = 1; column < side - 1; column++) {
			const at = row * side + column;
			const flow = gathered[at] as number;
			if (flow < net.water) continue;
			if ((filled[at] as number) - (height[at] as number) > net.flooded)
				continue;
			let around = 0;
			for (const [dr, dc] of steps)
				around += gathered[at + dr * side + dc] as number;
			if (flow >= net.convergence * (around / 8)) ravine[at] = 1;
		}
	// Once begun, a ravine follows its net.water down to the edge, across the filled pits its net.water crosses
	// too: a ravine cut only where the net.convergence test holds broke into short pieces.
	for (let start = 0; start < count; start++) {
		if (!ravine[start]) continue;
		let at = target[start] as number;
		while (at >= 0 && !ravine[at]) {
			ravine[at] = 1;
			at = target[at] as number;
		}
	}
	// The main branch upstream of each cell: the neighbour that sends it the most net.water.
	const upstream = new Int32Array(count).fill(-1);
	for (let at = 0; at < count; at++) {
		const down = target[at] as number;
		if (down < 0 || !ravine[at]) continue;
		const known = upstream[down] as number;
		if (known < 0 || (gathered[at] as number) > (gathered[known] as number))
			upstream[down] = at;
	}
	const point = (at: number): [number, number] => {
		const row = Math.floor(at / side);
		const column = at - row * side;
		if (net.meander === 0) return [column * cell, row * cell];
		return [
			column * cell +
				(hashUnit(seed, layerMeander, column, row) - 0.5) * 2 * net.meander,
			row * cell +
				(hashUnit(seed, layerMeander + 1, column, row) - 0.5) * 2 * net.meander,
		];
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
			1 - ((filled[at] as number) - (height[at] as number)) / net.floodFade,
		);
	for (let at = 0; at < count; at++) {
		const flow = gathered[at] as number;
		const down = target[at] as number;
		if (!ravine[at] || down < 0) continue;
		const row = Math.floor(at / side);
		const column = at - row * side;
		const edge = Math.min(row, column, side - 1 - row, side - 1 - column);
		const fade = Math.min(edge / net.edgeFade, 1);
		const mask = thistlewake.mask(
			seed,
			grid.first + column * cell,
			grid.first + row * cell,
		);
		const depth =
			Math.min(net.depthPerRoot * Math.sqrt(flow - net.water), net.deepest) *
			mask *
			fade *
			dry(at);
		if (depth <= 0) continue;
		const width = Math.min(
			net.headWidth + net.widthPerRoot * Math.sqrt(flow),
			net.widest,
		);
		const downFlow = gathered[down] as number;
		const downDepth =
			Math.min(
				net.depthPerRoot * Math.sqrt(downFlow - net.water),
				net.deepest,
			) *
			mask *
			fade *
			dry(down);
		stroke(grid, field, smoothed(at), smoothed(down), depth, downDepth, width);
	}
}

/** Cuts one channel segment into the fine grid: a rounded trough, its depth eased from one end to the other. */
function stroke(
	grid: FineGrid,
	field: Float64Array,
	[ax, ay]: [number, number],
	[bx, by]: [number, number],
	depthA: number,
	depthB: number,
	width: number,
) {
	const minU = Math.max(0, Math.floor((Math.min(ax, bx) - width) / grid.cell));
	const maxU = Math.min(
		grid.side - 1,
		Math.ceil((Math.max(ax, bx) + width) / grid.cell),
	);
	const minV = Math.max(0, Math.floor((Math.min(ay, by) - width) / grid.cell));
	const maxV = Math.min(
		grid.side - 1,
		Math.ceil((Math.max(ay, by) + width) / grid.cell),
	);
	const ex = bx - ax;
	const ey = by - ay;
	const length = ex * ex + ey * ey;
	for (let v = minV; v <= maxV; v++)
		for (let u = minU; u <= maxU; u++) {
			const px = u * grid.cell - ax;
			const py = v * grid.cell - ay;
			const t =
				length > 0 ? Math.min(1, Math.max(0, (px * ex + py * ey) / length)) : 0;
			const qx = px - t * ex;
			const qy = py - t * ey;
			const share = 1 - (qx * qx + qy * qy) / (width * width);
			if (share <= 0) continue;
			const cut = (depthA + (depthB - depthA) * t) * share * share;
			const at = v * grid.side + u;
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
 * `order` lists the cells as the flood reached them: from low to high filled height, a cell after every
 * cell it can drain into, so `accumulate` walks it backwards instead of sorting.
 */
export function fill(
	height: Float64Array,
	side: number,
): { filled: Float64Array; order: Int32Array } {
	const filled = Float64Array.from(height);
	const order = new Int32Array(height.length);
	let reached = 0;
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
		order[reached++] = at;
		const row = Math.floor(at / side);
		const column = at - row * side;
		// Clip the neighbourhood once per cell, before visiting any neighbours.
		const lastRow = Math.min(row + 1, side - 1);
		const firstColumn = Math.max(0, column - 1);
		const lastColumn = Math.min(column + 1, side - 1);
		const floor = (filled[at] as number) + 1e-3;
		for (let r = Math.max(0, row - 1); r <= lastRow; r++) {
			const rowStart = r * side;
			for (let c = firstColumn; c <= lastColumn; c++) {
				const next = rowStart + c;
				if (done[next]) continue;
				done[next] = 1;
				if ((filled[next] as number) < floor) filled[next] = floor;
				heap.push(next);
			}
		}
	}
	return { filled, order };
}

/**
 * The cells (counting itself) whose water passes through each cell, by D8 on the filled heights, and the
 * cell each one drains into (-1 on the edge).
 */
export function accumulate(
	filled: Float64Array,
	side: number,
	order: Int32Array,
): {
	gathered: Float64Array;
	target: Int32Array;
} {
	const count = filled.length;
	const gathered = new Float64Array(count).fill(1);
	const targets = new Int32Array(count).fill(-1);
	// Highest first: a cell passes on its water only after every cell above it has (cells of equal height
	// never drain into each other, so their order does not matter).
	for (let i = count - 1; i >= 0; i--) {
		const at = order[i] as number;
		const row = Math.floor(at / side);
		const column = at - row * side;
		let steepest = 0;
		let target = -1;
		const lastRow = Math.min(row + 1, side - 1);
		const firstColumn = Math.max(0, column - 1);
		const lastColumn = Math.min(column + 1, side - 1);
		const own = filled[at] as number;
		// Visit in row-major order so equal downhill slopes keep the same target.
		for (let r = Math.max(0, row - 1); r <= lastRow; r++) {
			const rowStart = r * side;
			for (let c = firstColumn; c <= lastColumn; c++) {
				const next = rowStart + c;
				if (next === at) continue;
				// A diagonal neighbour is farther: compare the drop per metre.
				const slope =
					(own - (filled[next] as number)) /
					(r !== row && c !== column ? Math.SQRT2 : 1);
				if (slope > steepest) {
					steepest = slope;
					target = next;
				}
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
	private readonly items: Int32Array;
	size = 0;
	constructor(private readonly key: Float64Array) {
		this.items = new Int32Array(key.length);
	}
	private less(a: number, b: number) {
		const ka = this.key[a] as number;
		const kb = this.key[b] as number;
		return ka < kb || (ka === kb && a < b);
	}
	push(value: number) {
		const items = this.items;
		let at = this.size++;
		while (at > 0) {
			const parent = (at - 1) >> 1;
			if (!this.less(value, items[parent] as number)) break;
			items[at] = items[parent] as number;
			at = parent;
		}
		items[at] = value;
	}
	pop(): number {
		const items = this.items;
		const top = items[0] as number;
		const size = --this.size;
		const last = items[size] as number;
		let at = 0;
		for (;;) {
			const left = at * 2 + 1;
			if (left >= size) break;
			const right = left + 1;
			const child =
				right < size && this.less(items[right] as number, items[left] as number)
					? right
					: left;
			if (!this.less(items[child] as number, last)) break;
			items[at] = items[child] as number;
			at = child;
		}
		items[at] = last;
		return top;
	}
}
