// biome-ignore-all lint/style/noNonNullAssertion: Search indices come from the bounded graph and grid frontiers.
import {
	cellInRegion,
	type Position,
	REGION_COLUMNS,
	REGION_SIDE,
	regionOf,
	type WorldMap,
	worldPosition,
} from "./world-map.ts";

export function findRegionRoute(
	map: WorldMap,
	start: number,
	goal: number,
): number[] {
	if (!map.regions[start] || !map.regions[goal]) {
		throw new RangeError("Unknown route region.");
	}
	const parents = new Int16Array(map.regions.length).fill(-1);
	parents[start] = start;
	const queue = [start];
	for (let head = 0; head < queue.length && parents[goal] === -1; head++) {
		const current = queue[head]!;
		for (const next of map.regions[current]!.neighbors) {
			if (parents[next] !== -1) continue;
			parents[next] = current;
			queue.push(next);
		}
	}
	if (parents[goal] === -1) throw new Error("No path between regions.");
	const route = [];
	for (let region = goal; region !== start; region = parents[region]!) {
		route.push(region);
	}
	return route.reverse();
}

function findLocalRoute(
	terrain: readonly number[],
	start: number,
	goal: number,
): number[] {
	if (start === goal) return [];
	const cost = new Float64Array(terrain.length).fill(Infinity);
	const scores = new Float64Array(terrain.length);
	const parents = new Int16Array(terrain.length);
	const open = [start];
	const queued = new Uint8Array(terrain.length);
	queued[start] = 1;
	cost[start] = 0;
	const goalX = goal % REGION_SIDE;
	const goalY = Math.floor(goal / REGION_SIDE);
	while (open.length > 0) {
		let best = 0;
		for (let i = 1; i < open.length; i++) {
			if (scores[open[i]!]! < scores[open[best]!]!) best = i;
		}
		const current = open[best]!;
		if (current === goal) {
			const route = [];
			for (let cell = goal; cell !== start; cell = parents[cell]!) {
				route.push(cell);
			}
			return route.reverse();
		}
		open[best] = open.at(-1)!;
		open.pop();
		queued[current] = 0;
		const x = current % REGION_SIDE;
		const y = Math.floor(current / REGION_SIDE);
		if (x > 0) visit(current - 1, x - 1, y);
		if (x < REGION_SIDE - 1) visit(current + 1, x + 1, y);
		if (y > 0) visit(current - REGION_SIDE, x, y - 1);
		if (y < REGION_SIDE - 1) visit(current + REGION_SIDE, x, y + 1);

		function visit(next: number, x: number, y: number) {
			const nextCost = cost[current]! + terrain[next]!;
			if (nextCost >= cost[next]!) return;
			cost[next] = nextCost;
			scores[next] = nextCost + Math.abs(x - goalX) + Math.abs(y - goalY);
			parents[next] = current;
			if (queued[next] === 0) {
				queued[next] = 1;
				open.push(next);
			}
		}
	}
	throw new Error("No path in a walkable region.");
}

function gates(from: number, to: number): [number, number] {
	const middle = REGION_SIDE / 2;
	const last = REGION_SIDE - 1;
	if (to === from + 1)
		return [middle * REGION_SIDE + last, middle * REGION_SIDE];
	if (to === from - 1)
		return [middle * REGION_SIDE, middle * REGION_SIDE + last];
	if (to === from + REGION_COLUMNS)
		return [last * REGION_SIDE + middle, middle];
	return [middle, last * REGION_SIDE + middle];
}

/** Return every following cell up to and including the goal. */
export function findRoute(
	map: WorldMap,
	start: Position,
	goal: Position,
): Position[] {
	let region = regionOf(start);
	let cell = cellInRegion(start);
	const route: Position[] = [];
	for (const next of findRegionRoute(map, region, regionOf(goal))) {
		const [exit, entrance] = gates(region, next);
		appendLocal(exit);
		region = next;
		cell = entrance;
		route.push(worldPosition(region, cell));
	}
	appendLocal(cellInRegion(goal));
	return route;

	function appendLocal(end: number) {
		for (const step of findLocalRoute(
			map.regions[region]!.terrain,
			cell,
			end,
		)) {
			route.push(worldPosition(region, step));
		}
	}
}
