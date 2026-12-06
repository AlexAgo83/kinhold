import { fieldItems } from "../../content/field-inventory";
import type { LootContainer } from "../../content/region-loot";
import { HOURS_PER_DAY } from "../sim/game-clock";
import type { Inventory } from "../sim/inventory";
import type { MapPoint } from "../sim/point";
import type { Character } from "../ui/character-creator";

import type { FieldCharacterSave } from "./field-character-session";

export const regionId = "thistlewake";

/** One member of the company: who they are, their sheet, and where they stand. */
export type CompanySave = {
	character: Character | null;
	sheet?: FieldCharacterSave;
	position: MapPoint;
	heading: number;
};

/** The current save format. Each older version has one upgrade step below, so old saves keep loading. */
export type RegionSave = {
	version: 3;
	scene: "region";
	region: typeof regionId;
	day: number;
	hour: number;
	/** Every member of the company, in roster order; `selected` indexes the one the player controls. */
	company: CompanySave[];
	selected: number;
	/** Loot left in the region; older saves start with the default loot. */
	loot?: LootContainer[];
};

/** Version 2 held a single character beside the region state. */
type RegionSaveV2 = Omit<RegionSave, "version" | "company" | "selected"> & {
	version: 2;
} & CompanySave;

/** Brings a stored save of any known version to the current format, or null if it is not a save. */
export function upgradeSave(stored: unknown): RegionSave | null {
	let save = stored as RegionSave | RegionSaveV2 | null;
	if (save?.version === 2) {
		const { version: _, character, sheet, position, heading, ...rest } = save;
		save = {
			...rest,
			version: 3,
			company: [{ character, sheet, position, heading }],
			selected: 0,
		} satisfies RegionSave;
	}
	return validSave(save) ? save : null;
}

/** The company with the selected member replaced by `member`; a new game starts a company of one. */
export const withSelected = (
	loaded: RegionSave | undefined,
	member: CompanySave,
) => ({
	company: loaded
		? loaded.company.map((other, index) =>
				index === loaded.selected ? member : other,
			)
		: [member],
	selected: loaded?.selected ?? 0,
});

const validMember = (member: CompanySave) =>
	Number.isFinite(member?.position?.x) &&
	Number.isFinite(member.position.y) &&
	Number.isFinite(member.heading) &&
	(member.character === null ||
		(typeof member.character?.name === "string" &&
			(member.character.body === "woman" || member.character.body === "man") &&
			Array.isArray(member.character.worn) &&
			Boolean(member.character.proportions)));

export type SaveSlot = {
	id: string;
	save: RegionSave;
	savedAt: number | null;
	kind: "manual" | "automatic";
	place: "ford" | "thistlewake";
};

const legacyKey = "kinfall.save";
const slotsKey = "kinfall.saves";

function validSave(save: RegionSave | null): save is RegionSave {
	if (
		save?.version === 3 &&
		save.scene === "region" &&
		save.region === regionId &&
		Array.isArray(save.company) &&
		save.company.length > 0 &&
		save.company.every(validMember) &&
		Number.isInteger(save.selected) &&
		save.selected >= 0 &&
		save.selected < save.company.length &&
		Number.isSafeInteger(save.day) &&
		save.day >= 1 &&
		Number.isInteger(save.hour) &&
		save.hour >= 0 &&
		save.hour < HOURS_PER_DAY &&
		(save.loot === undefined || Array.isArray(save.loot))
	)
		return true;
	return false;
}

function readStorage(key: string): unknown {
	try {
		return JSON.parse(localStorage.getItem(key) ?? "null");
	} catch {
		return null;
	}
}

function upgradeSlot(slot: SaveSlot | null): SaveSlot | null {
	const save = upgradeSave(slot?.save);
	return slot && save ? { ...slot, save } : null;
}

function validSlot(slot: SaveSlot | null): slot is SaveSlot {
	return (
		typeof slot?.id === "string" &&
		slot.save !== undefined &&
		Number.isSafeInteger(slot.savedAt) &&
		(slot.kind === "manual" || slot.kind === "automatic") &&
		(slot.place === "ford" || slot.place === "thistlewake")
	);
}

/**
 * Drops the items a save holds that the game no longer has (the bow, arrows, rope, herbs, waterskin
 * and notebook were removed), and the bags and loose items left empty by it; chests stay.
 */
function withKnownItems(save: RegionSave): RegionSave {
	const known = (inventory: Inventory): Inventory => ({
		...inventory,
		items: inventory.items.filter(({ kind }) =>
			Object.hasOwn(fieldItems, kind),
		),
	});
	return {
		...save,
		company: save.company.map((member) =>
			member.sheet
				? {
						...member,
						sheet: {
							...member.sheet,
							inventory: known(member.sheet.inventory),
						},
					}
				: member,
		),
		...(save.loot && {
			loot: save.loot
				.map((box) => ({ ...box, inventory: known(box.inventory) }))
				.filter((box) => box.kind === "chest" || box.inventory.items.length),
		}),
	};
}

export function listSaves(): SaveSlot[] {
	const stored = readStorage(slotsKey);
	const slots = Array.isArray(stored)
		? stored
				.map(upgradeSlot)
				.filter(validSlot)
				.map((slot) => ({ ...slot, save: withKnownItems(slot.save) }))
				.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
		: [];
	const legacy = upgradeSave(readStorage(legacyKey));
	if (legacy)
		slots.push({
			id: "legacy",
			save: withKnownItems(legacy),
			savedAt: null,
			kind: "manual",
			place: "thistlewake",
		});
	return slots;
}

export function readSave(id?: string): RegionSave | undefined {
	const slots = listSaves();
	return (id ? slots.find((slot) => slot.id === id) : slots[0])?.save;
}

// randomUUID exists only in secure contexts; the game is also served over plain http on a LAN.
const slotId = () =>
	crypto.randomUUID?.() ??
	`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** One new slot per manual save. The legacy slot remains readable in its original key. */
export function writeSave(save: RegionSave, place: SaveSlot["place"]) {
	try {
		const slot: SaveSlot = {
			id: slotId(),
			save,
			savedAt: Date.now(),
			kind: "manual",
			place,
		};
		const slots = listSaves().filter(({ id }) => id !== "legacy");
		localStorage.setItem(slotsKey, JSON.stringify([slot, ...slots]));
		return true;
	} catch {
		return false;
	}
}

/** The save as the player would see it change: elapsed time counts once a whole in-game minute has passed. */
export function saveProgress(snapshot: RegionSave) {
	return JSON.stringify({
		...snapshot,
		company: snapshot.company.map(({ sheet, ...member }) => ({
			...member,
			sheet: sheet && { ...sheet, hour: Math.floor(sheet.hour * 60) / 60 },
		})),
	});
}
