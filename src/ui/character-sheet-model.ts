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
	mind: "calm";
	mindReason: "millRest";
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
	load(): {
		weight: number;
		limit: number;
		tier: "normal" | "burdened" | "overloaded";
	};
	fits(id: string, to: SheetTarget): boolean;
	move(id: string, to: SheetTarget): boolean;
	rotate(cell: SheetCell): SheetCell;
	use(id: string): boolean;
};

export type SheetMember = {
	name: string;
	profile(): SheetProfile;
	inventory: SheetInventory;
};
