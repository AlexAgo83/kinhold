import type { CombatPoint } from "./combat-types.ts";

const steps = [
	{ x: 1, y: 0, cost: 10 },
	{ x: -1, y: 0, cost: 10 },
	{ x: 0, y: 1, cost: 10 },
	{ x: 0, y: -1, cost: 10 },
	{ x: 1, y: 1, cost: 14 },
	{ x: 1, y: -1, cost: 14 },
	{ x: -1, y: 1, cost: 14 },
	{ x: -1, y: -1, cost: 14 },
];

/**
 * Shortest 8-way route on the field grid, ignoring other fighters.
 * Returns the cells after `from`, ending at the reachable cell nearest to `to`.
 */
export function findFieldPath(
	from: CombatPoint,
	to: CombatPoint,
	width: number,
	height: number,
	canWalk: (point: CombatPoint) => boolean = () => true,
	limit = 40_000,
): CombatPoint[] {
	const index = (x: number, y: number) => y * width + x;
	const walkable = (x: number, y: number) =>
		x >= 0 && y >= 0 && x < width && y < height && canWalk({ x, y });
	const goal = {
		x: Math.max(0, Math.min(width - 1, Math.round(to.x))),
		y: Math.max(0, Math.min(height - 1, Math.round(to.y))),
	};
	const estimate = (x: number, y: number) => {
		const dx = Math.abs(x - goal.x);
		const dy = Math.abs(y - goal.y);
		return 10 * Math.max(dx, dy) + 4 * Math.min(dx, dy);
	};
	const start = index(from.x, from.y);
	const cost = new Map<number, number>([[start, 0]]);
	const parent = new Map<number, number>();
	const closed = new Set<number>();
	// Binary heap of [priority, cell].
	const heap: [number, number][] = [[estimate(from.x, from.y), start]];
	const push = (item: [number, number]) => {
		heap.push(item);
		let i = heap.length - 1;
		while (i > 0) {
			const up = (i - 1) >> 1;
			const above = heap[up] as [number, number];
			if (above[0] <= item[0]) break;
			heap[i] = above;
			i = up;
		}
		heap[i] = item;
	};
	const pop = () => {
		const top = heap[0] as [number, number];
		const last = heap.pop() as [number, number];
		if (heap.length) {
			let i = 0;
			for (;;) {
				const left = 2 * i + 1;
				if (left >= heap.length) break;
				const right = left + 1;
				const child =
					right < heap.length &&
					(heap[right] as [number, number])[0] <
						(heap[left] as [number, number])[0]
						? right
						: left;
				if ((heap[child] as [number, number])[0] >= last[0]) break;
				heap[i] = heap[child] as [number, number];
				i = child;
			}
			heap[i] = last;
		}
		return top;
	};
	let best = start;
	let bestEstimate = estimate(from.x, from.y);
	while (heap.length && closed.size < limit) {
		const [, current] = pop();
		if (closed.has(current)) continue;
		closed.add(current);
		const x = current % width;
		const y = (current - x) / width;
		const remaining = estimate(x, y);
		if (remaining < bestEstimate) {
			best = current;
			bestEstimate = remaining;
		}
		if (remaining === 0) break;
		const spent = cost.get(current) ?? 0;
		for (const step of steps) {
			const nx = x + step.x;
			const ny = y + step.y;
			if (!walkable(nx, ny)) continue;
			// No corner cutting past blocked cells.
			if (
				step.x &&
				step.y &&
				(!walkable(x + step.x, y) || !walkable(x, y + step.y))
			)
				continue;
			const next = index(nx, ny);
			const total = spent + step.cost;
			if (total >= (cost.get(next) ?? Infinity)) continue;
			cost.set(next, total);
			parent.set(next, current);
			push([total + estimate(nx, ny), next]);
		}
	}
	const path: CombatPoint[] = [];
	for (let cell = best; cell !== start; ) {
		const x = cell % width;
		path.push({ x, y: (cell - x) / width });
		const up = parent.get(cell);
		if (up === undefined) break;
		cell = up;
	}
	return path.reverse();
}
