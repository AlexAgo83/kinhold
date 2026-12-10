import type { Character } from "./character-creator";
import type {
	familyLabels,
	needLabels,
	needWords,
	partLabels,
	slotLabels,
	statisticLabels,
} from "./character-sheet-profile";

type Part = keyof typeof partLabels;
export type SheetSlot = keyof typeof slotLabels;
type Statistic = keyof typeof statisticLabels;
type Family = keyof typeof familyLabels;

export type SheetIdentity = {
	origin: "thistlewake" | "gleaner" | "ferryman";
	trade: "scout" | "herbalist" | "carpenter" | "hunter";
};

export type SheetProfile = SheetIdentity & {
	age: number;
	health: readonly {
		part: Part;
		value: number;
		band: "healthy" | "hurt" | "critical";
	}[];
	wound?: { part: Part; days: number };
	needs: readonly {
		need: keyof typeof needLabels;
		value: number;
		word: keyof typeof needWords;
	}[];
	maxCondition: number;
	attributes: readonly { statistic: Statistic; level: number }[];
	families: readonly {
		family: Family;
		skills: readonly {
			statistic: Exclude<
				Statistic,
				"strength" | "toughness" | "agility" | "perception"
			>;
			level: number;
			lastUse?: string;
			improved: boolean;
		}[];
	}[];
	maxLevel: number;
};

export type SheetCell = { x: number; y: number; rotated?: boolean };
export type SheetTarget = SheetCell | SheetSlot;
export type SheetItem = { id: string; kind: string; at: SheetTarget };

export type SheetInventory = {
	width: number;
	height: number;
	slots: readonly SheetSlot[];
	items: readonly SheetItem[];
	size(item: SheetItem, rotated?: boolean): { width: number; height: number };
	grams(item: SheetItem): number;
	load(): {
		weight: number;
		limit: number;
		tier: "normal" | "burdened" | "overloaded";
	};
	fits(id: string, to: SheetTarget): boolean;
	move(id: string, to: SheetTarget): boolean;
	rotate(cell: SheetCell): SheetCell;
	use(id: string): boolean;
	/** The equipment slots the item can go in. */
	slotsFor(id: string): readonly SheetSlot[];
	/** Whether the item is raw food and the member is at work, where it can be cooked. */
	cookable(id: string): boolean;
	cook(id: string): boolean;
	/** Whether the item can be bound with others of its kind into something new, at work. */
	makeable(id: string): boolean;
	make(id: string): boolean;
	/** Whether the item has a use (eat, treat). */
	usable(id: string): boolean;
	/** Moves an equipped item back into the first free cell. */
	stow(id: string): boolean;
	/** Drops the item on the ground at the character's feet. */
	drop(id: string): boolean;
	/** Repacks the backpack, the largest items first; false when they would not all fit. */
	sort(): boolean;
	/** The category chip the item falls under. */
	category(id: string): SheetCategory;
	/** The loose items lying within reach. */
	ground(): readonly SheetItem[];
	/** Picks a loose item within reach up into the backpack. */
	pickUp(id: string): boolean;
};

export type SheetCategory = "weapons" | "wear" | "food" | "tools";

export type SheetMember = {
	name: string;
	body: "man" | "woman";
	/** The look the sheet's live figure is drawn with, as in the scene. */
	look: Character | null;
	/** The garments shown by what is equipped now. */
	worn(): string[];
	profile(): SheetProfile;
	inventory: SheetInventory;
};

/** A body searched in the inventory window: what it holds, and moving an item between it and a member's backpack. */
export type SheetLoot = {
	name: string;
	inventory: SheetInventory;
	/** Takes an item off the body into the member's backpack, as far as it fits and its load allows. */
	take(member: number, id: string, to: SheetTarget): boolean;
	/** Lays an item of the member's backpack on the body. */
	give(member: number, id: string, to: SheetTarget): boolean;
};

export type ItemMenuAction =
	| { action: "use" | "cook" | "make" | "unequip" | "drop" }
	| { action: "equip"; slot: SheetSlot };

/** What the item's context menu offers: use when it has a use, equip (swapping) or take off, and drop. */
export function itemMenuActions(
	inventory: SheetInventory,
	item: SheetItem,
): ItemMenuAction[] {
	const actions: ItemMenuAction[] = [];
	if (inventory.usable(item.id)) actions.push({ action: "use" });
	if (inventory.cookable(item.id)) actions.push({ action: "cook" });
	if (inventory.makeable(item.id)) actions.push({ action: "make" });
	// A free slot first; otherwise the first one, whose item goes back to the backpack.
	const fitting = inventory.slotsFor(item.id);
	const slot =
		fitting.find((key) => inventory.fits(item.id, key)) ?? fitting[0];
	if (typeof item.at === "string") actions.push({ action: "unequip" });
	else if (slot) actions.push({ action: "equip", slot });
	actions.push({ action: "drop" });
	return actions;
}
