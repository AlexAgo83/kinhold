import { fieldSide, type ResourceFields } from "../world/resource-fields";
import type { Region } from "./camp";

/**
 * Where camps settle (docs/design/world-history.md, slices 3 to 5 and M-2324): which cells can hold one, what a site
 * is worth (food, a river bank near, room round it) and the searches for a free one over the whole map or round a camp.
 */

/** A river bank this many cells away or nearer adds to the score of a site; farther, or none, adds nothing. */
const waterReach = 14;
/** Water capacity that marks a bank. */
const bankWater = 2000;
const minFood = 500;
/** Cells (Chebyshev) between two standing camps. */
export const spacing = 4;

/** Candidate sites looked at when a band settles: the best of a random few. */
const samples = 48;
/** The score every viable site has, and the part of its food that adds to it. */
const base = 4000;
const foodShare = 16;

export const column = (cell: number) => cell % fieldSide;
export const row = (cell: number) => (cell / fieldSide) | 0;
/** A site needs food, and nothing else: wells, springs and lakes serve where no river runs. */
export const viable = (fields: ResourceFields, cell: number) =>
	(fields.capacity.game[cell] as number) +
		(fields.capacity.berries[cell] as number) >=
	minFood;

/**
 * What a site offers. Food decides whether a camp can live there (`viable`), and a dull base keeps it from deciding
 * where bands settle: scored by food alone, every band chose the richest biome and the others stayed empty
 * (seed 11: 139 of 150 camps in Thistlewake). A river bank near is a small plus.
 */
const score = (region: Region, cell: number) =>
	base +
	((region.fields.capacity.game[cell] as number) +
		(region.fields.capacity.berries[cell] as number)) /
		foodShare +
	((region.waterDistance[cell] as number) > 0
		? (waterReach + 1 - (region.waterDistance[cell] as number)) * 10
		: 0);

/** Cells to a side of a block of the crowding grid; a candidate feels the camps of its block and the eight round it. */
const blockSize = 6;
export const blocks = Math.ceil(fieldSide / blockSize);
export const blockOf = (cell: number) =>
	Math.floor(row(cell) / blockSize) * blocks +
	Math.floor(column(cell) / blockSize);

/** The camps standing in the block of a cell and the eight round it (about twelve cells each way). */
function crowd(region: Region, cell: number) {
	const bx = Math.floor(column(cell) / blockSize);
	const by = Math.floor(row(cell) / blockSize);
	let n = 0;
	for (let y = Math.max(0, by - 1); y <= Math.min(blocks - 1, by + 1); y++)
		for (let x = Math.max(0, bx - 1); x <= Math.min(blocks - 1, bx + 1); x++)
			n += region.crowd[y * blocks + x] as number;
	return n;
}

/** What a candidate site is worth: its food and water, less the crowd, with a good deal of luck. */
const worth = (region: Region, cell: number) =>
	(score(region, cell) * (0.5 + region.rng())) /
	(1 + 0.6 * crowd(region, cell));

/** Cells to the nearest bank, by dilating every bank cell of the area out to the reach. */
export function waterDistances(fields: ResourceFields) {
	const distance = new Uint8Array(fieldSide * fieldSide);
	for (let cell = 0; cell < distance.length; cell++) {
		if ((fields.capacity.water[cell] as number) < bankWater) continue;
		const x0 = cell % fieldSide;
		const y0 = (cell / fieldSide) | 0;
		for (
			let y = Math.max(0, y0 - waterReach);
			y <= Math.min(fieldSide - 1, y0 + waterReach);
			y++
		)
			for (
				let x = Math.max(0, x0 - waterReach);
				x <= Math.min(fieldSide - 1, x0 + waterReach);
				x++
			) {
				const near = Math.max(Math.abs(x - x0), Math.abs(y - y0)) || 1;
				const at = y * fieldSide + x;
				if (distance[at] === 0 || near < (distance[at] as number))
					distance[at] = near;
			}
	}
	return distance;
}

export function free(region: Region, cell: number) {
	const x = column(cell);
	const y = row(cell);
	const reach = spacing - 1;
	for (let dy = -reach; dy <= reach; dy++) {
		const yy = y + dy;
		if (yy < 0 || yy >= fieldSide) continue;
		for (let dx = -reach; dx <= reach; dx++) {
			const xx = x + dx;
			if (xx >= 0 && xx < fieldSide && region.taken[yy * fieldSide + xx])
				return false;
		}
	}
	return true;
}

/** The best of `samples` random viable free sites of the area, with a little noise, or -1. */
export function findSite(region: Region) {
	const n = region.sites.length;
	let best = -1;
	let top = -1;
	for (let i = 0; i < samples && n > 0; i++) {
		const cell = region.sites[(region.rng() * n) | 0] as number;
		if (!free(region, cell)) continue;
		const value = worth(region, cell);
		if (value > top) {
			top = value;
			best = cell;
		}
	}
	return best;
}

/** The best viable free cell between `least` and `most` cells from `around`, or -1: where a split settles. */
export function findNear(
	region: Region,
	around: number,
	least: number,
	most: number,
) {
	let best = -1;
	let top = -1;
	const x0 = column(around);
	const y0 = row(around);
	const { column: left, row: upper, size } = region.area;
	for (
		let y = Math.max(upper, y0 - most);
		y <= Math.min(upper + size - 1, y0 + most);
		y++
	)
		for (
			let x = Math.max(left, x0 - most);
			x <= Math.min(left + size - 1, x0 + most);
			x++
		) {
			const cell = y * fieldSide + x;
			const away = Math.max(Math.abs(x - x0), Math.abs(y - y0));
			if (away < least || !viable(region.fields, cell) || !free(region, cell))
				continue;
			const value = worth(region, cell);
			if (value > top) {
				top = value;
				best = cell;
			}
		}
	return best;
}
