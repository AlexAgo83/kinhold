import type { Inventory } from "../src/sim/inventory";
import type { MapPoint } from "../src/sim/point";

/** A chest, a bush or an herb patch stays when emptied; a bag or a loose item is gone once empty. */
export type LootKind = "chest" | "bag" | "item" | "bush" | "herbs" | "carcass";
export type LootContainer = {
	id: string;
	kind: LootKind;
	/** Metres from the region start. */
	offset: MapPoint;
	inventory: Inventory;
	/** A picked bush or herb patch grows again at this game hour. */
	regrowsAt?: number;
	/** A carcass: the pack's dog it came from, and the game hour its body is gone. */
	dog?: number;
	expiresAt?: number;
};

/** Game hours a ditchdog's body lies on the ground: one day. */
export const carcassLife = 24;

/** The body of a slain ditchdog: two cuts of raw meat. */
export const carcass = (
	id: string,
	dog: number,
	offset: MapPoint,
	hour: number,
): LootContainer => ({
	id,
	kind: "carcass",
	offset,
	dog,
	expiresAt: hour + carcassLife,
	inventory: {
		width: 2,
		height: 1,
		items: [0, 1].map((x) => ({
			id: `${id}-meat-${x}`,
			kind: "meat",
			at: { x, y: 0 },
		})),
	},
});

/** Game hours a picked bush or herb patch takes to grow again: two and a half days. */
export const bushRegrowth = 60;

/** Whether a container is a plant that is picked clean and grows again. */
export const grows = ({ kind }: { kind: LootKind }) =>
	kind === "bush" || kind === "herbs";

/** A plant's crop: three handfuls, their ids made unique by the hour they grew. */
export function crop(id: string, kind: LootKind, hour = 0): Inventory {
	const item = kind === "herbs" ? "herbs" : "berries";
	return {
		width: 3,
		height: 1,
		items: [0, 1, 2].map((x) => ({
			id: `${id}-${item}-${Math.floor(hour)}-${x}`,
			kind: item,
			at: { x, y: 0 },
		})),
	};
}

export const berries = (id: string, hour = 0) => crop(id, "bush", hour);

const plant =
	(kind: "bush" | "herbs") =>
	(id: string, x: number, y: number): LootContainer => ({
		id,
		kind,
		offset: { x, y },
		inventory: crop(id, kind),
	});
const bush = plant("bush");
const herbs = plant("herbs");

function stock(
	width: number,
	height: number,
	items: Record<string, Inventory["items"][number]["at"]>,
	prefix: string,
): Inventory {
	return {
		width,
		height,
		items: Object.entries(items).map(([kind, at]) => ({
			id: `${prefix}-${kind}`,
			kind,
			at,
		})),
	};
}

/** Loot placed around the ford at the start of a new game. */
export function regionLoot(): LootContainer[] {
	return [
		{
			id: "mill-chest",
			kind: "chest",
			offset: { x: 6, y: -5 },
			inventory: stock(
				6,
				4,
				{
					rations: { x: 0, y: 0 },
					bandages: { x: 3, y: 0 },
					knife: { x: 0, y: 1 },
				},
				"mill-chest",
			),
		},
		{
			id: "abandoned-bag",
			kind: "bag",
			offset: { x: -4, y: 5 },
			inventory: stock(
				4,
				3,
				{
					rations: { x: 0, y: 0 },
					knife: { x: 3, y: 0 },
					bandages: { x: 0, y: 1 },
				},
				"abandoned-bag",
			),
		},
		{
			id: "dropped-sword",
			kind: "item",
			offset: { x: 3, y: 6 },
			inventory: stock(1, 3, { sword: { x: 0, y: 0 } }, "dropped-sword"),
		},
		bush("bush-mill", -9, -3),
		bush("bush-path", 11, 3),
		bush("bush-hollow", -3, -11),
		herbs("herbs-path", 8, 7),
		herbs("herbs-mill", -12, 2),
		herbs("herbs-hollow", 2, -13),
	];
}
