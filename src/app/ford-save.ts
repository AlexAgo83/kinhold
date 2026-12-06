import { fieldItems } from "../../content/field-inventory";
import type { LootContainer } from "../../content/region-loot";
import { HOURS_PER_DAY } from "../sim/game-clock";
import type { Inventory } from "../sim/inventory";
import type { MapPoint } from "../sim/point";
import type { Character } from "../ui/character-creator";

import type { FieldCharacterSave } from "./field-character-session";

export const regionId = "thistlewake";

export type RegionSave = {
	version: 2;
	scene: "region";
	region: typeof regionId;
	position: MapPoint;
	heading: number;
	day: number;
	hour: number;
	character: Character | null;
	sheet?: FieldCharacterSave;
	/** Loot left in the region; older saves start with the default loot. */
	loot?: LootContainer[];
};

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
		save?.version === 2 &&
		save.scene === "region" &&
		save.region === regionId &&
		Number.isFinite(save.position?.x) &&
		Number.isFinite(save.position?.y) &&
		Number.isFinite(save.heading) &&
		Number.isSafeInteger(save.day) &&
		save.day >= 1 &&
		Number.isInteger(save.hour) &&
		save.hour >= 0 &&
		save.hour < HOURS_PER_DAY &&
		(save.loot === undefined || Array.isArray(save.loot)) &&
		(save.character === null ||
			(typeof save.character?.name === "string" &&
				(save.character.body === "woman" || save.character.body === "man") &&
				Array.isArray(save.character.worn) &&
				save.character.proportions))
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

function validSlot(slot: SaveSlot | null): slot is SaveSlot {
	return (
		typeof slot?.id === "string" &&
		validSave(slot.save) &&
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
		...(save.sheet && {
			sheet: { ...save.sheet, inventory: known(save.sheet.inventory) },
		}),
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
				.filter(validSlot)
				.map((slot) => ({ ...slot, save: withKnownItems(slot.save) }))
				.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
		: [];
	const legacy = readStorage(legacyKey) as RegionSave | null;
	if (validSave(legacy))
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
	const sheet = snapshot.sheet;
	return JSON.stringify({
		...snapshot,
		sheet: sheet && { ...sheet, hour: Math.floor(sheet.hour * 60) / 60 },
	});
}
