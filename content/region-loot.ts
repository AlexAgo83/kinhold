import type { Inventory, ItemLocation } from "../src/sim/inventory";
import type { MapPoint } from "../src/sim/point";
import { fieldItems } from "./field-inventory";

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
	/** A deer not yet skinned: what it gives comes out only by the Skin action (`skinCarcass`). */
	skin?: boolean;
};

/** Game hours a ditchdog's body lies on the ground: one day. */
export const carcassLife = 24;

/** What a ditchdog's body holds. */
export const dogMeat = ["meat", "meat"] as const;

/** One thing a body holds: worn in an equipment slot, or loose in its pack. */
export type LootPiece =
	| string
	| { kind: string; slot?: Extract<ItemLocation, string> };

/**
 * The body of a slain ditchdog or raider, with what it carries laid out in a row and what it wears in its slots. A
 * ditchdog's body is gone in a day; a raider's, which wears something, lies on until the region is left.
 */
export const carcass = (
	id: string,
	dog: number,
	offset: MapPoint,
	hour: number,
	items: readonly LootPiece[] = dogMeat,
): LootContainer => {
	let x = 0;
	let height = 1;
	let worn = false;
	const placed = items.map((piece, index) => {
		const { kind, slot } =
			typeof piece === "string" ? { kind: piece, slot: undefined } : piece;
		const item = { id: `${id}-${kind}-${index}` };
		if (slot) {
			worn = true;
			return { ...item, kind, at: slot };
		}
		const { width = 1, height: tall = 1 } = fieldItems[kind] ?? {};
		const at = { x, y: 0 };
		x += width;
		height = Math.max(height, tall);
		return { ...item, kind, at };
	});
	return {
		id,
		kind: "carcass",
		offset,
		dog,
		...(!worn && { expiresAt: hour + carcassLife }),
		inventory: {
			width: Math.max(worn ? 6 : 2, x),
			height: Math.max(worn ? 4 : 1, height),
			items: placed,
		},
	};
};

/** Game hours a deer's body lies on the ground before it is gone: three days. */
export const gameLife = 72;
/** Game hours skinning a deer takes: six seconds at the normal pace. */
export const skinHours = 0.1;
/**
 * What a skinned deer gives: four cuts of venison (48 food, a day's eating for two), its hide and a bone.
 */
export const deerYield = [
	"venison",
	"venison",
	"venison",
	"venison",
	"hide",
	"bone",
] as const;

/** A slain deer, whole: it has to be skinned before anything can be taken from it. */
export const gameCarcass = (
	id: string,
	dog: number,
	offset: MapPoint,
	hour: number,
): LootContainer => ({
	...carcass(id, dog, offset, hour, []),
	skin: true,
	expiresAt: hour + gameLife,
});

/** The deer once skinned: its cuts laid out to take, on the same body and clock. */
export const skinCarcass = (box: LootContainer): LootContainer => ({
	...carcass(box.id, box.dog ?? 0, box.offset, 0, deerYield),
	expiresAt: box.expiresAt,
});

/** A raider's body: it lies on, searched or not, and an emptied one stays marked as such. */
export const lyingBody = (box: LootContainer) =>
	box.kind === "carcass" && box.expiresAt === undefined;

/** Game hours a picked bush or herb patch takes to grow again: one day. */
export const bushRegrowth = 24;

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

/**
 * The loot laid by hand round the ford at the start of a new game: the mill chest, a bag, a sword, and one
 * bush and one herb patch by the path. The rest grows from the world seed (`wildLoot`). The bushes and
 * patches once fixed by the mill and the hollow keep loading from older saves, which store their loot.
 */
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
		bush("bush-path", 11, 3),
		herbs("herbs-path", 8, 7),
	];
}
