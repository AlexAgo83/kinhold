import type { Point } from "./world-plan";

/** The ground a river is routed over: height in metres at a point of the plan frame, with no river cut in. */
export type Relief = (x: number, y: number) => number;

const lattice = 128;
/** How far either side of the straight line between two control points a river may be routed, in metres. */
const corridor = 1536;
/** Metres of cost per metre of climb: a river goes round a hill rather than over it, up to a long detour. */
const climbCost = 60;
/** The least a metre of river costs, so that a long descent does not pay for a detour. */
const downhillFloor = 0.7;

const steps: readonly (readonly [number, number])[] = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
	[1, 1],
	[-1, -1],
	[1, -1],
	[-1, 1],
];

/**
 * The inner points of the least-cost path a river takes from `from` to `to` (excluded), over a 128 m
 * lattice of the ground: climbing is dear and going downhill is cheap, so the river follows the valleys and
 * only crosses a ridge where it is lowest. The path is smoothed twice so that the lattice steps do not
 * show. Deterministic: ties are broken by node number.
 */
export function routeRiver(from: Point, to: Point, relief: Relief): Point[] {
	const minX = Math.min(from[0], to[0]) - corridor;
	const minY = Math.min(from[1], to[1]) - corridor;
	const width =
		Math.ceil((Math.max(from[0], to[0]) + corridor - minX) / lattice) + 1;
	const height =
		Math.ceil((Math.max(from[1], to[1]) + corridor - minY) / lattice) + 1;
	const heights = new Float64Array(width * height).fill(Number.NaN);
	const heightOf = (node: number) => {
		let value = heights[node] as number;
		if (Number.isNaN(value)) {
			value = relief(
				minX + (node % width) * lattice,
				minY + Math.floor(node / width) * lattice,
			);
			heights[node] = value;
		}
		return value;
	};
	const column = (x: number) => Math.round((x - minX) / lattice);
	const row = (y: number) => Math.round((y - minY) / lattice);
	const start = row(from[1]) * width + column(from[0]);
	const goal = row(to[1]) * width + column(to[0]);
	const cost = new Float64Array(width * height).fill(Number.POSITIVE_INFINITY);
	const before = new Int32Array(width * height).fill(-1);
	const heap: [number, number][] = [];
	const push = (key: number, node: number) => {
		heap.push([key, node]);
		let at = heap.length - 1;
		while (at > 0) {
			const up = (at - 1) >> 1;
			const a = heap[up] as [number, number];
			const b = heap[at] as [number, number];
			if (a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1])) break;
			heap[up] = b;
			heap[at] = a;
			at = up;
		}
	};
	const pop = (): [number, number] => {
		const top = heap[0] as [number, number];
		const last = heap.pop() as [number, number];
		if (heap.length > 0) {
			heap[0] = last;
			let at = 0;
			for (;;) {
				const left = at * 2 + 1;
				const right = left + 1;
				let least = at;
				const less = (i: number, j: number) => {
					const a = heap[i] as [number, number];
					const b = heap[j] as [number, number];
					return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
				};
				if (left < heap.length && less(left, least)) least = left;
				if (right < heap.length && less(right, least)) least = right;
				if (least === at) break;
				const swap = heap[at] as [number, number];
				heap[at] = heap[least] as [number, number];
				heap[least] = swap;
				at = least;
			}
		}
		return top;
	};
	cost[start] = 0;
	push(0, start);
	while (heap.length > 0) {
		const [key, node] = pop();
		if (node === goal) break;
		if (key > (cost[node] as number)) continue;
		const c = node % width;
		const r = Math.floor(node / width);
		for (const [dc, dr] of steps) {
			const nc = c + dc;
			const nr = r + dr;
			if (nc < 0 || nr < 0 || nc >= width || nr >= height) continue;
			const next = nr * width + nc;
			const run = dc !== 0 && dr !== 0 ? lattice * Math.SQRT2 : lattice;
			const climb = heightOf(next) - heightOf(node);
			const step = climb > 0 ? run + climb * climbCost : run * downhillFloor;
			const total = (cost[node] as number) + step;
			if (total < (cost[next] as number)) {
				cost[next] = total;
				before[next] = node;
				push(total, next);
			}
		}
	}
	const nodes: Point[] = [];
	for (let at = goal; at !== start && at >= 0; at = before[at] as number)
		nodes.push([
			minX + (at % width) * lattice,
			minY + Math.floor(at / width) * lattice,
		]);
	if ((before[goal] as number) < 0 && goal !== start) return [];
	nodes.reverse();
	// The lattice nodes nearest the ends are replaced by the ends themselves, which the caller keeps.
	let path: Point[] = [from, ...nodes.slice(0, -1), to];
	for (let pass = 0; pass < 2; pass++) {
		const next: Point[] = [path[0] as Point];
		for (let i = 1; i < path.length - 1; i++) {
			const [ax, ay] = path[i - 1] as Point;
			const [bx, by] = path[i] as Point;
			const [cx, cy] = path[i + 1] as Point;
			next.push([(ax + bx * 2 + cx) / 4, (ay + by * 2 + cy) / 4]);
		}
		next.push(path[path.length - 1] as Point);
		path = next;
	}
	return path.slice(1, -1);
}
