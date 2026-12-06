import type { Inventory } from "../src/sim/inventory";
import type { MapPoint } from "../src/sim/point";

/** A chest or a bush stays when emptied; a bag or a loose item is gone once empty. */
export type LootKind = "chest" | "bag" | "item" | "bush";
export type LootContainer = {
	id: string;
	kind: LootKind;
	/** Metres from the region start. */
	offset: MapPoint;
	inventory: Inventory;
	/** A picked bush bears fruit again at this game hour. */
	regrowsAt?: number;
};

/** Game hours a picked bush takes to bear fruit again: two and a half days. */
export const bushRegrowth = 60;

/** A bush's crop: three handfuls of berries, their ids made unique by the hour they ripened. */
export function berries(id: string, hour = 0): Inventory {
	return {
		width: 3,
		height: 1,
		items: [0, 1, 2].map((x) => ({
			id: `${id}-berries-${Math.floor(hour)}-${x}`,
			kind: "berries",
			at: { x, y: 0 },
		})),
	};
}

const bush = (id: string, x: number, y: number): LootContainer => ({
	id,
	kind: "bush",
	offset: { x, y },
	inventory: berries(id),
});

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
	];
}
