export const REGION_SIDE = 8;
const REGION_COLUMNS = 8;
export const MAP_SIDE = REGION_SIDE * REGION_COLUMNS;

export type Position = { x: number; y: number };

type Region = {
	id: number;
	neighbors: number[];
	terrain: number[];
};

export type WorldMap = {
	regions: Region[];
};

export function randomIndex(random: () => number, length: number): number {
	return Math.floor(random() * length);
}

export function createWorldMap(
	random: () => number,
	terrainAt?: (position: Position, baseCost: number) => number,
): WorldMap {
	const regions = Array.from({ length: REGION_COLUMNS ** 2 }, (_, id) => {
		const x = id % REGION_COLUMNS;
		const y = Math.floor(id / REGION_COLUMNS);
		const neighbors = [];
		if (x > 0) neighbors.push(id - 1);
		if (x < REGION_COLUMNS - 1) neighbors.push(id + 1);
		if (y > 0) neighbors.push(id - REGION_COLUMNS);
		if (y < REGION_COLUMNS - 1) neighbors.push(id + REGION_COLUMNS);
		const terrain = Array.from({ length: REGION_SIDE ** 2 }, (_, cell) => {
			const baseCost = 1 + randomIndex(random, 4);
			return terrainAt?.(worldPosition(id, cell), baseCost) ?? baseCost;
		});
		return { id, neighbors, terrain };
	});
	// A region connection is usable only if both sides of its gate are dry.
	for (const region of regions) {
		region.neighbors = region.neighbors.filter((neighbor) => {
			const [exit, entrance] = regionGates(region.id, neighbor);
			return (
				Number.isFinite(region.terrain[exit]) &&
				Number.isFinite(regions[neighbor]?.terrain[entrance])
			);
		});
	}
	return { regions };
}

export function regionGates(from: number, to: number): [number, number] {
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

export function terrainCost(map: WorldMap, position: Position): number {
	return (
		map.regions[regionOf(position)]?.terrain[cellInRegion(position)] ?? Infinity
	);
}

export function regionOf({ x, y }: Position): number {
	return (
		Math.floor(y / REGION_SIDE) * REGION_COLUMNS + Math.floor(x / REGION_SIDE)
	);
}

export function cellInRegion({ x, y }: Position): number {
	return (y % REGION_SIDE) * REGION_SIDE + (x % REGION_SIDE);
}

export function worldPosition(region: number, cell: number): Position {
	return {
		x: (region % REGION_COLUMNS) * REGION_SIDE + (cell % REGION_SIDE),
		y:
			Math.floor(region / REGION_COLUMNS) * REGION_SIDE +
			Math.floor(cell / REGION_SIDE),
	};
}

export function distance(a: Position, b: Position): number {
	return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}
