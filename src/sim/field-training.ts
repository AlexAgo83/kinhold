import { type LevelRise, type Practice, train } from "./characteristics";
import {
	exert,
	type FieldProfile,
	needsPace,
	useSupply,
} from "./field-character";
import type { Gait, TravelOrder } from "./field-orders";
import {
	carriedGrams,
	carryLimit,
	encumbrance,
	firstFit,
	type Inventory,
	type ItemDefinitions,
	itemDefinition,
} from "./inventory";
import type { MapPoint } from "./point";
import { legPace } from "./wounds";

export function fieldTraining(
	profile: FieldProfile,
	inventory: Inventory,
	definitions: ItemDefinitions,
	hour: () => number,
	onRise: (event: LevelRise, point: MapPoint) => void,
) {
	let weight = carriedGrams(inventory, definitions);
	const limit = () => carryLimit(profile.stats.strength.level);
	function practice(action: Practice, difficulty: number, point: MapPoint) {
		train(profile.stats, action, difficulty, hour(), (event) =>
			onRise(event, point),
		);
	}
	return {
		paceFactor() {
			const agility = profile.stats.agility.level;
			const tier = encumbrance(weight, limit());
			const loadFactor =
				tier === "normal" ? 1 : tier === "burdened" ? 0.8 : 0.55;
			return (
				(1 + (agility - 10) / 200) *
				loadFactor *
				needsPace(profile) *
				legPace(profile)
			);
		},
		complete(
			order: TravelOrder,
			distance: number,
			point: MapPoint,
			gait: Gait,
		) {
			const effort = Math.min(3, distance / 12);
			const load = weight / limit();
			exert(profile, effort, gait === "run");
			if (gait === "run") practice("run", effort, point);
			if (gait === "sneak") practice("sneak", effort, point);
			if (load >= 0.8) practice("carry", effort * load, point);
			else if (load >= 0.5) practice("loadedWalk", effort * load, point);
			if (order === "gather") practice("chop", 1, point);
			if (order === "work" && profile.needs.fatigue > 40)
				practice("tiredWork", 1, point);
		},
		search(point: MapPoint) {
			practice("search", 1, point);
		},
		/** Cooks raw food in place: the item turns into its cooked kind and the member practises cooking. */
		cook(id: string, point: MapPoint) {
			const item = inventory.items.find((entry) => entry.id === id);
			const cooked = item && itemDefinition(definitions, item.kind).cooksInto;
			if (!item || !cooked) return false;
			weight +=
				itemDefinition(definitions, cooked).grams -
				itemDefinition(definitions, item.kind).grams;
			item.kind = cooked;
			item.cookedAt = profile.stats.cooking.level;
			practice("cook", 1, point);
			return true;
		},
		/** Binds the item with others of its kind into what they make together, at work; the member practises crafting. */
		make(id: string, point: MapPoint) {
			const item = inventory.items.find((entry) => entry.id === id);
			const recipe = item && itemDefinition(definitions, item.kind).makes;
			if (!item || !recipe) return false;
			const same = inventory.items.filter((entry) => entry.kind === item.kind);
			if (same.length < recipe.count) return false;
			const used = [item, ...same.filter((entry) => entry !== item)].slice(
				0,
				recipe.count,
			);
			let made = 0;
			for (const entry of used) {
				inventory.items.splice(inventory.items.indexOf(entry), 1);
				made += itemDefinition(definitions, entry.kind).grams;
			}
			const at = firstFit(inventory, definitions, recipe.kind);
			if (!at) {
				inventory.items.push(...used);
				return false;
			}
			inventory.items.push({
				id: `${recipe.kind}-made-${inventory.items.length}-${used[0]?.id}`,
				kind: recipe.kind,
				at,
			});
			weight += itemDefinition(definitions, recipe.kind).grams - made;
			practice("craft", 1, point);
			return true;
		},
		/** Eats or treats with an item: on the member, or on another's profile when `onto` is given. */
		use(id: string, point: MapPoint, onto?: FieldProfile) {
			const index = inventory.items.findIndex((item) => item.id === id);
			const item = inventory.items[index];
			if (!item) return false;
			const {
				grams,
				use: supply,
				food,
				heal,
			} = itemDefinition(definitions, item.kind);
			// A cook feeds more through the level they cooked at; a healer heals more through their own level.
			const amount =
				supply === "eat"
					? food === undefined
						? food
						: food * (1 + (item.cookedAt ?? 0) / 200)
					: heal === undefined
						? heal
						: heal * (1 + profile.stats.medicine.level / 100);
			if (!supply || !useSupply(onto ?? profile, supply, hour(), amount))
				return false;
			inventory.items.splice(index, 1);
			weight -= grams;
			if (supply === "treat") practice("treat", 1.5, point);
			return true;
		},
	};
}
