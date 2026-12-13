import {
	fieldItems,
	startingInventory,
	wornGarments,
} from "../../content/field-inventory";
import { fireComfort } from "../sim/camp";
import {
	attributes,
	type LevelRise,
	maximumLevel,
	roseToday,
	skillFamilies,
} from "../sim/characteristics";
import { shake } from "../sim/combat";
import { exposure } from "../sim/exposure";
import {
	bodyParts,
	type FieldProfile,
	healthBand,
	isDead,
	isNight,
	maximumCondition,
	needState,
	needs,
	partHealth,
	passNeeds,
	startingProfile,
	worstWound,
} from "../sim/field-character";
import type { RestPose } from "../sim/field-orders";
import { fieldTraining } from "../sim/field-training";
import { HOURS_PER_DAY } from "../sim/game-clock";
import {
	canMove,
	carriedGrams,
	carryLimit,
	encumbrance,
	firstFit,
	type Inventory,
	itemDefinition,
	itemSize,
	moveItem,
	rotateItem,
	slots,
	sortItems,
} from "../sim/inventory";
import type { MapPoint } from "../sim/point";
import { loyalty } from "../sim/recruit";
import { swimFatiguePerHour } from "../sim/swim";
import { raining } from "../sim/weather";
import type { Character } from "../ui/character-creator";
import type {
	SheetCategory,
	SheetMember,
	SheetProfile,
} from "../ui/character-sheet-model";

export type FieldCharacterSave = {
	hour: number;
	profile: FieldProfile;
	inventory: Inventory;
	/** A recruit's loyalty to the company (see `recruit`); members who started with it have none. */
	loyalty?: number;
};

function displayProfile(profile: FieldProfile, hour: number): SheetProfile {
	return {
		age: profile.age,
		origin: profile.origin,
		trade: profile.trade,
		health: bodyParts.map((part) => {
			const value = partHealth(profile, part, hour);
			return { part, value, band: healthBand(value) };
		}),
		wound: worstWound(profile, hour),
		needs: needs.map((need) => {
			const value = profile.needs[need];
			return { need, value, word: needState(need, value) };
		}),
		maxCondition: maximumCondition,
		attributes: attributes.map((statistic) => ({
			statistic,
			level: profile.stats[statistic].level,
		})),
		families: (
			Object.keys(skillFamilies) as (keyof typeof skillFamilies)[]
		).map((family) => ({
			family,
			skills: skillFamilies[family].map((statistic) => ({
				statistic,
				level: profile.stats[statistic].level,
				lastUse: profile.stats[statistic].lastUse,
				improved: roseToday(profile.stats[statistic], hour),
			})),
		})),
		maxLevel: maximumLevel,
	};
}

/** The category chip an item falls under in the inventory window. */
export function itemCategory(kind: string | undefined): SheetCategory {
	const definition = kind ? itemDefinition(fieldItems, kind) : undefined;
	if (definition?.slots?.includes("rightHand")) return "weapons";
	if (definition?.slots) return "wear";
	return definition?.use === "eat" ? "food" : "tools";
}

export function fieldCharacterSession(
	character: Character | null,
	initialHour: number,
	saved: FieldCharacterSave | undefined,
	hour: () => number,
	onRise: (event: LevelRise, point: MapPoint) => void,
	rest: () => RestPose | undefined = () => undefined,
	/** Whether the character sits by a lit fire: it rests them and lifts their morale (see `camp`). */
	warm: () => boolean = () => false,
	/** Whether the character is swimming: it tires them, the more for what they carry (see `swimFatiguePerHour`). */
	swimming: () => boolean = () => false,
) {
	const profile =
		saved?.profile ??
		startingProfile(
			initialHour,
			character?.origin ?? "thistlewake",
			character?.trade ?? "scout",
		);
	const inventory = saved?.inventory ?? startingInventory(character?.worn);
	const training = fieldTraining(profile, inventory, fieldItems, hour, onRise);
	// The needs stand as of this hour; reading them first lets the time since pass.
	let needsHour = saved?.hour ?? initialHour;
	let loyal = saved?.loyalty;
	/** How the night, the rain, the worn garments and a fire stand for the character at `hours`. */
	const weatherOn = (hours: number) =>
		exposure({
			night: isNight(hours % HOURS_PER_DAY),
			rain: raining(hours),
			garments: wornGarments(inventory),
			fire: warm(),
		});
	function settle() {
		const now = hour();
		if (loyal !== undefined)
			loyal = loyalty(
				loyal,
				profile.needs.morale,
				Math.max(0, now - needsHour),
			);
		passNeeds(profile, now - needsHour, {
			rest: rest(),
			night: isNight(now % HOURS_PER_DAY),
		});
		const hours = now - needsHour;
		if (hours > 0 && swimming())
			profile.needs.fatigue = Math.min(
				100,
				profile.needs.fatigue +
					swimFatiguePerHour(
						carriedGrams(inventory, fieldItems),
						carryLimit(profile.stats.strength.level),
					) *
						hours,
			);
		if (hours > 0 && warm()) {
			const comfort = fireComfort(hours);
			profile.needs.fatigue = Math.max(
				0,
				profile.needs.fatigue - comfort.fatigue,
			);
			shake(profile, comfort.morale);
		}
		// Cold nights and rain wear down a member left out in them, as they stand at this hour. Read only when
		// time has passed: a member is settled several times a field step, and the worn garments cost.
		const weather = hours > 0 ? weatherOn(now) : undefined;
		if (weather && weather.fatigue > 0) {
			profile.needs.fatigue = Math.min(
				100,
				profile.needs.fatigue + weather.fatigue * hours,
			);
			profile.health.torso = Math.max(
				0,
				profile.health.torso - weather.health * hours,
			);
		}
		needsHour = Math.max(needsHour, now);
		return now;
	}
	return {
		...training,
		save: (): FieldCharacterSave => ({
			hour: settle(),
			profile,
			inventory,
			...(loyal === undefined ? {} : { loyalty: loyal }),
		}),
		/** How the character stands against the weather now: warm, covered, cold or soaked. */
		exposure: () => weatherOn(settle()).state,
		/** A recruit's loyalty as of now, or none for a member who started with the company. */
		loyalty: () => {
			settle();
			return loyal;
		},
		/** Uses a supply of the pack on another member's body, at a point. */
		treat: (id: string, point: MapPoint, onto: FieldProfile) => {
			settle();
			return training.use(id, point, onto);
		},
		dead: () => {
			settle();
			return isDead(profile);
		},
		/** The needs as of now. */
		needs: () => {
			settle();
			return profile.needs;
		},
		/** The needs and body conditions the card and the roster show. */
		status: () => displayProfile(profile, settle()),
		pack: inventory,
		packLimit: () => carryLimit(profile.stats.strength.level),
		worn: () => wornGarments(inventory),
		sheet(
			name: string,
			player: () => MapPoint,
			drop: (id: string) => boolean,
			/** Whether the member is at work, where raw food can be cooked. */
			working: () => boolean = () => false,
			/** The loose items within reach, and how to pick one up into this pack. */
			ground: {
				items(): readonly { id: string; kind: string }[];
				take(id: string): boolean;
			} = { items: () => [], take: () => false },
		): SheetMember {
			return {
				name,
				body: character?.body ?? "man",
				look: character,
				worn: () => wornGarments(inventory),
				profile: () => displayProfile(profile, settle()),
				inventory: {
					width: inventory.width,
					height: inventory.height,
					slots,
					items: inventory.items,
					size: (item, rotated) =>
						itemSize(itemDefinition(fieldItems, item.kind), rotated),
					grams: (item) => itemDefinition(fieldItems, item.kind).grams,
					load: () => {
						const weight = carriedGrams(inventory, fieldItems);
						const limit = carryLimit(profile.stats.strength.level);
						return { weight, limit, tier: encumbrance(weight, limit) };
					},
					fits: (id, to) => canMove(inventory, fieldItems, id, to),
					move: (id, to) => moveItem(inventory, fieldItems, id, to),
					rotate: rotateItem,
					use: (id) => {
						settle();
						return training.use(id, player());
					},
					slotsFor: (id) => {
						const item = inventory.items.find((entry) => entry.id === id);
						return (item && itemDefinition(fieldItems, item.kind).slots) || [];
					},
					cookable: (id) => {
						const item = inventory.items.find((entry) => entry.id === id);
						return Boolean(
							working() &&
								item &&
								itemDefinition(fieldItems, item.kind).cooksInto,
						);
					},
					cook: (id) => {
						settle();
						return training.cook(id, player());
					},
					makeable: (id) => {
						const item = inventory.items.find((entry) => entry.id === id);
						const recipe = item && itemDefinition(fieldItems, item.kind).makes;
						return Boolean(
							working() &&
								item &&
								recipe &&
								inventory.items.filter((entry) => entry.kind === item.kind)
									.length >= recipe.count,
						);
					},
					make: (id) => {
						settle();
						return training.make(id, player());
					},
					usable: (id) => {
						const item = inventory.items.find((entry) => entry.id === id);
						return Boolean(item && itemDefinition(fieldItems, item.kind).use);
					},
					stow: (id) => {
						const item = inventory.items.find((entry) => entry.id === id);
						const at = item && firstFit(inventory, fieldItems, item.kind);
						return Boolean(at && moveItem(inventory, fieldItems, id, at));
					},
					drop,
					sort: () => sortItems(inventory, fieldItems),
					category: (id) =>
						itemCategory(
							inventory.items.find((entry) => entry.id === id)?.kind,
						),
					ground: () =>
						ground
							.items()
							.map(({ id, kind }) => ({ id, kind, at: { x: 0, y: 0 } })),
					pickUp: (id) => ground.take(id),
				},
			};
		},
	};
}
