import { crop, type LootContainer } from "../../content/region-loot";
import type { MapPoint } from "../sim/point";
import { seededRandom } from "../sim/random";
import { chestStock, wild } from "./region-wild-loot";

/**
 * Wild loot over the whole map, drawn cell by cell from the world seed (docs/design/world-seed-per-game.md).
 * A plant cell is `plantCell` metres on a side and a chest cell `chestCell`; the same seed and cell always give
 * the same loot with the same ids, so a bush picked in a save is found picked again. The ring round the start,
 * within `wild.radius`, belongs to `wildLoot` and no cell draws there.
 */
export const plantCell = 64;
export const chestCell = 320;
/** Chances a plant cell holds a berry bush and an herb patch, and a chest cell holds a chest. */
const chance = { bush: 0.45, herbs: 0.35, chest: 0.5 };

/** The id marker every loot box of a cell carries, which the streaming tells wild boxes apart by. */
export const cellMark = "-cell-";
export const isCellLoot = (id: string) => id.includes(cellMark);

/** A random stream owned by one cell of one kind, whatever the order cells are asked in. */
const streamOf = (seed: number, cx: number, cy: number, salt: number) =>
	seededRandom(
		(seed ^ Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ salt) >>> 0,
	);

const between = (a: MapPoint, b: MapPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * The loot of one cell (its integer coordinates), in metres from the region start. `fits` says whether a spot
 * can hold loot: not in water, not on a steep slope, inside the region. A spot that does not fit is drawn
 * again, up to eight times.
 */
export function wildCell(
	seed: number,
	kind: "plants" | "chests",
	cx: number,
	cy: number,
	fits: (offset: MapPoint) => boolean,
): LootContainer[] {
	const size = kind === "plants" ? plantCell : chestCell;
	const random = streamOf(seed, cx, cy, kind === "plants" ? 0x51 : 0xc4);
	const spot = (): MapPoint | undefined => {
		for (let attempt = 0; attempt < 8; attempt++) {
			// Rounded to a tenth, kept inside the cell it was drawn for.
			const inside = (index: number) =>
				Math.min(
					Math.round((index + random()) * size * 10) / 10,
					(index + 1) * size - 0.1,
				);
			const at = { x: inside(cx), y: inside(cy) };
			if (between(at, { x: 0, y: 0 }) <= wild.radius) continue;
			if (fits(at)) return at;
		}
		return undefined;
	};
	const loot: LootContainer[] = [];
	if (kind === "plants") {
		for (const plant of ["bush", "herbs"] as const) {
			const drawn = random() < chance[plant];
			const offset = drawn ? spot() : undefined;
			const id = `${plant}${cellMark}${cx}_${cy}`;
			if (offset)
				loot.push({ id, kind: plant, offset, inventory: crop(id, plant) });
		}
		return loot;
	}
	const drawn = random() < chance.chest;
	const offset = drawn ? spot() : undefined;
	const id = `chest${cellMark}${cx}_${cy}`;
	if (offset)
		loot.push({
			id,
			kind: "chest",
			offset,
			inventory: chestStock(id, random),
		});
	return loot;
}

/** The integer cells of a `size` grid that lie within `radius` metres of an offset. */
export function cellsAround(at: MapPoint, radius: number, size: number) {
	const cells: { cx: number; cy: number }[] = [];
	const reach = Math.ceil(radius / size);
	const cx0 = Math.floor(at.x / size);
	const cy0 = Math.floor(at.y / size);
	for (let cx = cx0 - reach; cx <= cx0 + reach; cx++)
		for (let cy = cy0 - reach; cy <= cy0 + reach; cy++) {
			const centre = { x: (cx + 0.5) * size, y: (cy + 0.5) * size };
			if (between(centre, at) <= radius + size * 0.71) cells.push({ cx, cy });
		}
	return cells;
}
