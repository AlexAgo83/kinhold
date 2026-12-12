import { fieldItems } from "../../content/field-inventory";
import { type LootContainer, lyingBody } from "../../content/region-loot";
import type { CameraView } from "../render/ford-camera";
import type { Wound } from "../sim/field-character";
import {
	type GameSpeed,
	gameSpeeds,
	type OrdersSave,
} from "../sim/field-orders";
import { HOURS_PER_DAY } from "../sim/game-clock";
import type { Inventory } from "../sim/inventory";
import type { MapPoint } from "../sim/point";
import type { ResidentCampSave, ResidentSave } from "../sim/resident-save";
import type { WorldKnowledgeSave } from "../sim/world-explored-knowledge";
import { withColours } from "../ui/character-colours";
import type { Character } from "../ui/character-creator";
import { faceSettings } from "../ui/character-face";
import { generateCompanions, seedFrom } from "../ui/companions";

import type { FieldCharacterSave } from "./field-character-session";
import type { CampSave } from "./region-camp";
import type { regionCompany } from "./region-company";
import type { PackSave } from "./region-pack-session";
import { withoutRejectedGarments } from "./save-rejected-garments";
import { defaultWorldSeed, isWorldSeed } from "./world-seed";

export const regionId = "thistlewake";

/** One member of the company: who they are, their sheet, and where they stand. */
export type CompanySave = {
	character: Character | null;
	sheet?: FieldCharacterSave;
	/** Its gait, task and queued goals; older saves start idle. */
	orders?: OrdersSave;
	position: MapPoint;
	heading: number;
};

/** What a save keeps of the game around the company. */
export type SessionSave = {
	speed: GameSpeed;
	/** Whether anyone was selected, the others selected beside the leader, and the groups bound to number keys. */
	selected: boolean;
	others: number[];
	groups: [number, number][];
	pack?: PackSave;
	/** The campfire, if one was lit; older saves have none. */
	camp?: CampSave;
	/** The residents of the camp, in camp order. */
	residents?: ResidentSave[];
	/** The versioned stock and assignments for the camp. */
	residentCamp?: ResidentCampSave;
	/** The one resident of the saves before the camp: read back as a camp of one, no longer written. */
	resident?: ResidentSave;
	/** The tiles of the Broad the company has walked and the places it has heard of or visited; older saves have none. */
	explored?: WorldKnowledgeSave;
};

/** The current save format. Each older version has one upgrade step below, so old saves keep loading. */
export type RegionSave = {
	version: 11;
	scene: "region";
	region: typeof regionId;
	day: number;
	hour: number;
	/** Every member of the company, in roster order; `selected` indexes the one the player controls. */
	company: CompanySave[];
	selected: number;
	/** Loot left in the region; older saves start with the default loot. */
	loot?: LootContainer[];
	/** Where the camera was; older saves open on the leader. */
	camera?: CameraView;
	/** The game around the company: its speed, the selection and groups, and the pack. */
	session?: SessionSave;
	/** The seed of the generated world beyond the baked area, drawn at a new game; older saves have the default. */
	worldSeed: number;
	/**
	 * Saved on the baked start square, before the start was generated (M-2005): once loaded, the company arrives
	 * at the generated arrival as a new game would, and its camp moves with it (`moveSession` in save-moved.ts).
	 */
	moved?: true;
};

/** Version 10 was saved on the baked start square, where version 11 stands on the generated start. */
type RegionSaveV10 = Omit<RegionSave, "version" | "moved"> & { version: 10 };

/** Version 9 could hold the five generated garments taken out of the game (save-rejected-garments.ts). */
type RegionSaveV9 = Omit<RegionSaveV10, "version"> & { version: 9 };

/** Version 8 had no world seed, where version 9 keeps one: an older save keeps the world it always had. */
type RegionSaveV8 = Omit<RegionSave, "version" | "worldSeed"> & { version: 8 };

/** Version 7 characters stored skin as one of six tone indices, where version 8 keeps a `#rrggbb` colour and skin layers. */
type RegionSaveV7 = Omit<RegionSave, "version"> & { version: 7 };

/** Version 6 characters stored hair as one of six tone indices, where version 7 keeps a `#rrggbb` colour. */
type RegionSaveV6 = Omit<RegionSave, "version"> & { version: 6 };

/** Version 5 characters had no face settings, where version 6 keeps them, empty for the modelled face. */
type RegionSaveV5 = Omit<RegionSave, "version"> & { version: 5 };

/** Version 4 stored one scripted wound per character, where version 5 keeps a list. */
type RegionSaveV4 = Omit<RegionSave, "version" | "company"> & {
	version: 4;
	company: (Omit<CompanySave, "sheet"> & {
		sheet?: Omit<FieldCharacterSave, "profile"> & {
			profile: Omit<FieldCharacterSave["profile"], "wounds"> & {
				wound?: Omit<Wound, "bleeding">;
			};
		};
	})[];
};

/** Version 2 held a single character beside the region state. */
type RegionSaveV2 = Omit<RegionSave, "version" | "company" | "selected"> & {
	version: 2;
} & CompanySave;

/** Version 3 let a company hold any number of members, and a game began with one. */
type RegionSaveV3 = Omit<RegionSave, "version"> & { version: 3 };

/** How far from the leader a companion generated for an old save stands, side by side. */
const companionOffsets = [
	{ x: 1.6, y: 0.6 },
	{ x: -1.6, y: 0.6 },
];

/** Brings a stored save of any known version to the current format, or null if it is not a save. */
export function upgradeSave(stored: unknown): RegionSave | null {
	let save = stored as
		| RegionSave
		| RegionSaveV10
		| RegionSaveV9
		| RegionSaveV8
		| RegionSaveV7
		| RegionSaveV6
		| RegionSaveV5
		| RegionSaveV4
		| RegionSaveV3
		| RegionSaveV2
		| null;
	if (save?.version === 2) {
		const { version: _, character, sheet, position, heading, ...rest } = save;
		save = {
			...rest,
			version: 3,
			company: [{ character, sheet, position, heading }],
			selected: 0,
		} satisfies RegionSaveV3;
	}
	if (save?.version === 3 && Array.isArray(save.company)) {
		// A game with a single character gets the two companions a new game now starts with, beside them.
		const [leader] = save.company;
		const companions =
			save.company.length === 1 && leader?.position
				? generateCompanions(seedFrom(leader.character?.name ?? ""), [
						leader.character?.name ?? "",
					]).map((character, index) => ({
						character,
						position: {
							x: leader.position.x + (companionOffsets[index]?.x ?? 0),
							y: leader.position.y + (companionOffsets[index]?.y ?? 0),
						},
						heading: leader.heading,
					}))
				: [];
		save = {
			...save,
			version: 4,
			company: [...save.company, ...companions],
		} as RegionSaveV4;
	}
	if (save?.version === 4 && Array.isArray(save.company)) {
		// The one scripted wound becomes the first entry of the list.
		save = {
			...save,
			version: 5,
			company: save.company.map((member) => {
				if (!member.sheet) return member as CompanySave;
				const { wound, ...profile } = member.sheet.profile;
				return {
					...member,
					sheet: {
						...member.sheet,
						profile: {
							...profile,
							wounds: wound ? [{ ...wound, bleeding: false }] : [],
						},
					},
				} as CompanySave;
			}),
		} satisfies RegionSaveV5;
	}
	if (save?.version === 5) save = { ...save, version: 6 };
	if (save?.version === 6) save = { ...save, version: 7 };
	if (save?.version === 7) save = { ...save, version: 8 };
	if (save?.version === 8)
		save = { ...save, version: 9, worldSeed: defaultWorldSeed };
	if (save?.version === 9)
		save = { ...withoutRejectedGarments(save), version: 10 };
	if (save?.version === 10) save = { ...save, version: 11, moved: true };
	if (!validSave(save as RegionSave | null)) return null;
	const valid = save as RegionSave;
	// Face settings, colours and skin layers come from the player's storage: keep the known ones, clamped, whatever the
	// version; old skin and hair tone indices become their colours here.
	return {
		...valid,
		// A seed the generator would not take is replaced, so a damaged field never costs the whole save.
		worldSeed: isWorldSeed(valid.worldSeed)
			? valid.worldSeed
			: defaultWorldSeed,
		...(valid.session &&
			!gameSpeeds.includes(valid.session.speed) && {
				session: { ...valid.session, speed: 1 },
			}),
		company: valid.company.map((member) =>
			member.character
				? {
						...member,
						character: withColours({
							...member.character,
							face: faceSettings(member.character.face),
							seed: Number.isInteger(member.character.seed)
								? member.character.seed
								: undefined,
						}),
					}
				: member,
		),
	};
}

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
	/** A name the player gave this saved game; the leader's name shows without one. */
	label?: string;
	/** Seconds of play when it was saved; older saves do not know them. */
	playSeconds?: number;
	/** A small JPEG data URL of the game when it was saved; only the newest saves keep one. */
	preview?: string;
	/** The named place the company stood in, when it stood in one. */
	placeName?: string;
	/** The version an older game saved before it was upgraded, kept to mark the save as older. */
	fromVersion?: number;
};

const legacyKey = "kinfall.save";
const slotsKey = "kinfall.saves";

function validSave(save: RegionSave | null): save is RegionSave {
	if (
		save?.version === 11 &&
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
	if (!slot || !save) return null;
	const stored = (slot.save as { version?: unknown }).version;
	const fromVersion =
		slot.fromVersion ??
		(typeof stored === "number" && stored < save.version ? stored : undefined);
	return fromVersion === undefined
		? { ...slot, save }
		: { ...slot, save, fromVersion };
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
 * and notebook were removed), and the bags and loose items left empty by it; chests and bushes stay.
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
				.filter(
					(box) =>
						box.kind === "chest" ||
						box.kind === "bush" ||
						box.kind === "herbs" ||
						lyingBody(box) ||
						box.skin ||
						box.inventory.items.length,
				),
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

export function readSlot(id?: string): SaveSlot | undefined {
	const slots = listSaves();
	return id ? slots.find((slot) => slot.id === id) : slots[0];
}

export function readSave(id?: string): RegionSave | undefined {
	return readSlot(id)?.save;
}

/** How many saves keep their screenshot; older ones lose it first, to stay within the storage quota. */
export const previewLimit = 12;

/** Drops the screenshots of every save past the newest `previewLimit` that have one. */
export function keepNewestPreviews(slots: readonly SaveSlot[]): SaveSlot[] {
	let kept = 0;
	return slots.map((slot) => {
		if (!slot.preview) return slot;
		kept += 1;
		if (kept <= previewLimit) return slot;
		const { preview: _, ...rest } = slot;
		return rest;
	});
}

// randomUUID exists only in secure contexts; the game is also served over plain http on a LAN.
const slotId = () =>
	crypto.randomUUID?.() ??
	`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** One new slot per manual save. The legacy slot remains readable in its original key. */
export function writeSave(
	save: RegionSave,
	place: SaveSlot["place"],
	extra: Pick<SaveSlot, "playSeconds" | "preview"> = {},
) {
	try {
		const slot: SaveSlot = {
			id: slotId(),
			save,
			savedAt: Date.now(),
			kind: "manual",
			place,
			...extra,
		};
		const slots = [slot, ...listSaves().filter(({ id }) => id !== "legacy")];
		try {
			localStorage.setItem(slotsKey, JSON.stringify(keepNewestPreviews(slots)));
		} catch {
			// A full storage never costs the save itself: write it again without any screenshot.
			const bare = slots.map(({ preview: _, ...rest }) => rest);
			localStorage.setItem(slotsKey, JSON.stringify(bare));
		}
		return true;
	} catch {
		return false;
	}
}

function changeSlots(change: (slots: SaveSlot[]) => SaveSlot[]) {
	try {
		const slots = listSaves().filter(({ id }) => id !== "legacy");
		localStorage.setItem(slotsKey, JSON.stringify(change(slots)));
		return true;
	} catch {
		return false;
	}
}

/** Deletes one saved game, the legacy one included. */
export function deleteSave(id: string) {
	if (id === "legacy") {
		localStorage.removeItem(legacyKey);
		return true;
	}
	return changeSlots((slots) => slots.filter((slot) => slot.id !== id));
}

/** Gives a saved game a name; an empty name restores the leader's. The legacy slot cannot be renamed. */
export function renameSave(id: string, label: string) {
	const name = label.trim().slice(0, 40);
	return (
		id !== "legacy" &&
		changeSlots((slots) =>
			slots.map((slot) => {
				if (slot.id !== id) return slot;
				const { label: _, ...rest } = slot;
				return name ? { ...rest, label: name } : rest;
			}),
		)
	);
}

/** The save as the player would see it change: elapsed time counts once a whole in-game minute has passed. */
export function saveProgress({ camera: _, ...snapshot }: RegionSave) {
	// The camera moves all the time and is no progress: it is left out of the comparison.
	return JSON.stringify({
		...snapshot,
		// The resident moves with the clock and is no progress either: the elapsed time already counts.
		session: snapshot.session && {
			...snapshot.session,
			resident: undefined,
			residents: undefined,
			residentCamp: undefined,
		},
		company: snapshot.company.map(({ sheet, ...member }) => ({
			...member,
			sheet: sheet && { ...sheet, hour: Math.floor(sheet.hour * 60) / 60 },
		})),
	});
}

/** The current save of a company: every member where they stand, with their sheet. */
export function snapshot(
	company: ReturnType<typeof regionCompany>,
	placements: readonly { position: MapPoint; heading: number }[],
	time: { day: number; hour: number },
	selected: number,
	worldSeed: number,
	loot: LootContainer[],
	camera?: CameraView,
	game?: SessionSave,
): RegionSave {
	return {
		version: 11,
		scene: "region",
		region: regionId,
		...time,
		company: placements.map((place, index) => ({
			...place,
			character: company[index]?.character ?? null,
			sheet: company[index]?.fieldCharacter.save(),
			orders: company[index]?.orders.snapshot(),
		})),
		selected,
		worldSeed,
		loot,
		camera,
		session: game,
	};
}
