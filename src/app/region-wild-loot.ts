import { fieldItems } from "../../content/field-inventory";
import {
	crop,
	type LootContainer,
	regionLoot,
} from "../../content/region-loot";
import { firstFit, type Inventory } from "../sim/inventory";
import type { MapPoint } from "../sim/point";
import { seededRandom } from "../sim/random";

/**
 * How the wild loot spreads round the start, in metres: berry bushes and herb patches over the ground the
 * company walks (a couple of each within reach of the start), and a few chests far apart. A plant keeps
 * `plantGap` from any other loot, a chest `chestGap` from another chest; nothing lies within `clear` of the
 * start, where the company stands.
 */
export const wild = {
	radius: 300,
	near: 40,
	nearPlants: 2,
	plants: 14,
	chests: 4,
	plantGap: 14,
	chestGap: 120,
	clear: 6,
};

/** What a chest in the wild may hold, drawn from the seed: garments, weapons, tools, a bag, some care. */
export const chestTable = [
	"helmet",
	"kettleHelmet",
	"leatherCap",
	"mailCoif",
	"ironCap",
	"nasalHelm",
	"greatHelm",
	"skullCrown",
	"gambeson",
	"hood",
	"cloak",
	"boots",
	"ridingBoots",
	"mailHauberk",
	"paddedTrousers",
	"mailChausses",
	"heavyBoots",
	"braies",
	"gloves",
	"shirt",
	"sword",
	"knife",
	"pack",
	"bandages",
	"rations",
	"shortCloak",
	"furMantle",
	"longTunic",
	"paddedUndershirt",
	"jerkin",
	"brigandine",
	"ropeBelt",
	"leatherBelt",
	"pouchBelt",
	"woolTrousers",
	"leatherChausses",
	"mittens",
	"gauntlets",
	"satchel",
	"frameRucksack",
	"sandals",
] as const;

/** Three to five things from the chest table, laid out in a 6 by 4 chest. */
export function chestStock(id: string, random: () => number): Inventory {
	const inventory: Inventory = { width: 6, height: 4, items: [] };
	const count = 3 + Math.floor(random() * 3);
	for (let index = 0; index < count; index++) {
		const kind =
			chestTable[Math.floor(random() * chestTable.length)] ?? "rations";
		const at = firstFit(inventory, fieldItems, kind);
		if (at) inventory.items.push({ id: `${id}-${kind}-${index}`, kind, at });
	}
	return inventory;
}

/**
 * The loot of a new game drawn from its world `seed`: the same seed always gives the same places and the
 * same chests. `fits` says whether a spot (metres from the start) can hold loot: not in water, not on a
 * steep slope, inside the region. A spot that does not fit is drawn again, up to forty times.
 */
export function wildLoot(
	seed: number,
	fits: (offset: MapPoint) => boolean,
): LootContainer[] {
	const random = seededRandom(seed);
	const taken = regionLoot().map(({ offset }) => offset);
	const chests: MapPoint[] = [];
	const place = (from: number, to: number, chest: boolean) => {
		for (let attempt = 0; attempt < 40; attempt++) {
			const angle = random() * 2 * Math.PI;
			// Even over the ring's area, not bunched toward its inner edge.
			const distance = Math.sqrt(from ** 2 + random() * (to ** 2 - from ** 2));
			const at = {
				x: Math.round(Math.cos(angle) * distance * 10) / 10,
				y: Math.round(Math.sin(angle) * distance * 10) / 10,
			};
			const gap = (other: MapPoint) =>
				Math.hypot(other.x - at.x, other.y - at.y);
			if (taken.some((other) => gap(other) < wild.plantGap)) continue;
			if (chest && chests.some((other) => gap(other) < wild.chestGap)) continue;
			if (!fits(at)) continue;
			taken.push(at);
			if (chest) chests.push(at);
			return at;
		}
		return undefined;
	};
	const loot: LootContainer[] = [];
	const plants = (
		kind: "bush" | "herbs",
		count: number,
		from: number,
		to: number,
	) => {
		for (let index = 0; index < count; index++) {
			const offset = place(from, to, false);
			const id = `${kind}-wild-${loot.filter((box) => box.kind === kind).length}`;
			if (offset) loot.push({ id, kind, offset, inventory: crop(id, kind) });
		}
	};
	for (const kind of ["bush", "herbs"] as const) {
		plants(kind, wild.nearPlants, wild.clear, wild.near);
		plants(kind, wild.plants, wild.near, wild.radius);
	}
	for (let index = 0; index < wild.chests; index++) {
		const offset = place(wild.near, wild.radius, true);
		const id = `chest-wild-${index}`;
		if (offset)
			loot.push({
				id,
				kind: "chest",
				offset,
				inventory: chestStock(id, random),
			});
	}
	return loot;
}

/** The steepest ground loot lies on: a rise of 35 cm a metre. */
const steepest = 0.35;
/** Metres loot keeps from the river's edge, as the flora does. */
const waterClearance = 6.5;

/**
 * Whether loot can lie at a map point: inside the region, clear of the river and on ground no steeper than
 * `steepest`, measured over 2 m to either side. The region has no buildings yet; they would be one more test.
 */
export function groundFits(
	{ x, y }: MapPoint,
	ground: {
		height: (x: number, y: number) => number;
		/** Metres to the river's edge, negative in it. */
		river: (x: number, y: number) => number;
		inside: (x: number, y: number) => boolean;
	},
) {
	if (!ground.inside(x, y) || ground.river(x, y) < waterClearance) return false;
	const across = ground.height(x + 2, y) - ground.height(x - 2, y);
	const along = ground.height(x, y + 2) - ground.height(x, y - 2);
	return Math.hypot(across, along) / 4 <= steepest;
}
