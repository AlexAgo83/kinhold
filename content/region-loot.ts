import type { Inventory } from "../src/sim/inventory";
import type { MapPoint } from "../src/sim/point";

/** A chest stays when emptied; a bag or a loose item is gone once empty. */
export type LootKind = "chest" | "bag" | "item";
export type LootContainer = {
	id: string;
	kind: LootKind;
	/** Metres from the region start. */
	offset: MapPoint;
	inventory: Inventory;
};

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
	];
}
