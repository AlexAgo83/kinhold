import { planMinY, tileColumns, tileMinX, tileRows } from "./world/world-plan";

/** The side of one tile of the exploration mask, the same 1,024 m as the generation tiles. */
const tileSize = 1024;
/** How near a member must stand to the edge of a tile for the company to count it as walked. */
export const exploreReach = 300;
const tileRowMin = planMinY / tileSize;
const tileCount = tileColumns * tileRows;

/** One bit per tile of the Broad plan, rows from the south edge, columns from the west edge. */
export type Explored = { readonly bits: Uint8Array };

/** What a save keeps of the mask: 128 bytes as 256 hex digits. */
export type ExploredSave = string;

export function createExplored(): Explored {
	return { bits: new Uint8Array(tileCount / 8) };
}

function bit(column: number, row: number): number {
	return row * tileColumns + column;
}

export function isExplored(
	explored: Explored,
	column: number,
	row: number,
): boolean {
	if (column < 0 || column >= tileColumns || row < 0 || row >= tileRows)
		return false;
	const index = bit(column, row);
	return ((explored.bits[index >> 3] ?? 0) & (1 << (index & 7))) !== 0;
}

/**
 * Marks the tiles a member standing at a point of the plan frame has walked: its own and any whose edge lies within
 * `reach` metres. Returns how many tiles were new. It allocates nothing, so a frame can call it for every member.
 */
export function markExplored(
	explored: Explored,
	x: number,
	y: number,
	reach = exploreReach,
): number {
	const firstColumn = Math.floor((x - reach) / tileSize) - tileMinX;
	const firstRow = Math.floor((y - reach) / tileSize) - tileRowMin;
	const lastColumn = Math.floor((x + reach) / tileSize) - tileMinX;
	const lastRow = Math.floor((y + reach) / tileSize) - tileRowMin;
	let added = 0;
	for (let row = Math.max(firstRow, 0); row <= lastRow; row++) {
		if (row >= tileRows) break;
		for (
			let column = Math.max(firstColumn, 0);
			column <= lastColumn;
			column++
		) {
			if (column >= tileColumns) break;
			const index = bit(column, row);
			const mask = 1 << (index & 7);
			const byte = explored.bits[index >> 3] ?? 0;
			if (byte & mask) continue;
			explored.bits[index >> 3] = byte | mask;
			added++;
		}
	}
	return added;
}

/** How many tiles have been walked. */
export function exploredCount(explored: Explored): number {
	let count = 0;
	for (const byte of explored.bits) {
		let rest = byte;
		while (rest) {
			count += rest & 1;
			rest >>= 1;
		}
	}
	return count;
}

export function exploredToSave(explored: Explored): ExploredSave {
	let text = "";
	for (const byte of explored.bits) text += byte.toString(16).padStart(2, "0");
	return text;
}

/** The mask a save kept; anything that is not 256 hex digits gives none, so a damaged field never costs the save. */
export function exploredFromSave(saved: unknown): Explored | undefined {
	if (typeof saved !== "string" || !/^[0-9a-f]+$/.test(saved)) return undefined;
	const explored = createExplored();
	if (saved.length !== explored.bits.length * 2) return undefined;
	for (let index = 0; index < explored.bits.length; index++)
		explored.bits[index] = Number.parseInt(
			saved.slice(index * 2, index * 2 + 2),
			16,
		);
	return explored;
}
