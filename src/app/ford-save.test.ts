import { afterEach, expect, test, vi } from "vitest";
import { startingInventory } from "../../content/field-inventory";
import { createResident, stepResident } from "../sim/resident";
import { snapshotResident } from "../sim/resident-save";
import { exploredCount } from "../sim/world-explored";
import {
	createKnowledge,
	knowledgeFromSave,
	knowledgeToSave,
	walkTo,
} from "../sim/world-explored-knowledge";
import {
	deleteSave,
	listSaves,
	type RegionSave,
	readSave,
	renameSave,
	upgradeSave,
	writeSave,
} from "./ford-save";
import { saveProgress } from "./ford-save-snapshot";

const save: RegionSave = {
	version: 11,
	worldSeed: 1234,
	scene: "region",
	region: "thistlewake",
	day: 1,
	hour: 10,
	company: [{ position: { x: 1030, y: 1030 }, heading: 0, character: null }],
	selected: 0,
};
// The single-character format every save used before the company list.
const version2 = {
	version: 2,
	scene: "region",
	region: "thistlewake",
	position: { x: 1030, y: 1030 },
	heading: 0,
	day: 1,
	hour: 10,
	character: null,
};

// A game saved while the company was a single character, before the two companions.
const version3 = { ...save, version: 3 };

test("a version 2 save upgrades to the leader and two generated companions beside them", () => {
	const upgraded = upgradeSave(version2);
	expect(upgraded?.version).toBe(11);
	expect(upgraded?.selected).toBe(0);
	expect(upgraded?.company).toHaveLength(3);
	expect(upgraded?.company[0]).toEqual(save.company[0]);
	expect(upgradeSave({ ...version2, version: 1 })).toBeNull();
	expect(upgradeSave({ ...save, selected: 1 })).toBeNull();
	expect(upgradeSave(save)).toEqual(save);
});

test("a version 3 save of one character gains two companions within three metres, the same ones each time", () => {
	const leader = {
		...version3.company[0],
		character: { name: "Varn", body: "man", worn: [], proportions: {} },
	};
	const old = { ...version3, company: [leader] };
	const upgraded = upgradeSave(old);
	if (!upgraded) throw new Error("Expected an upgraded save");
	expect(upgraded.version).toBe(11);
	expect(upgraded.company).toHaveLength(3);
	expect(upgraded.company[0]).toEqual({
		...leader,
		character: { ...leader.character, face: {} },
	});
	for (const member of upgraded.company.slice(1)) {
		expect(member.character?.name).toBeTruthy();
		expect(member.character?.name).not.toBe("Varn");
		expect(
			Math.hypot(member.position.x - 1030, member.position.y - 1030),
		).toBeLessThan(3);
		expect(member.sheet).toBeUndefined();
	}
	expect(upgradeSave(structuredClone(old))).toEqual(upgraded);
});

test("a version 3 save that already holds a company keeps its members", () => {
	const pair = {
		...version3,
		company: [version3.company[0], { ...version3.company[0], character: null }],
	};
	expect(upgradeSave(pair)?.company).toHaveLength(2);
});

test("a version 4 save wraps each character's scripted wound in a list", () => {
	const wound = { part: "leftArm", healsAt: 58, strengthFactor: 0.5 };
	const old = {
		...save,
		version: 4,
		company: [
			{
				...save.company[0],
				sheet: {
					hour: 10,
					inventory: { width: 10, height: 6, items: [] },
					profile: { age: 27, wound },
				},
			},
		],
	};
	const upgraded = upgradeSave(old);
	expect(upgraded?.version).toBe(11);
	expect(upgraded?.company[0]?.sheet?.profile.wounds).toEqual([
		{ ...wound, bleeding: false },
	]);
	expect(upgraded?.company[0]?.sheet?.profile).not.toHaveProperty("wound");
});

test("a version 5 save gives each character the modelled face, and face settings load clamped", () => {
	const character = { name: "Varn", body: "man", worn: [], proportions: {} };
	const old = {
		...save,
		version: 5,
		company: [{ ...save.company[0], character }, save.company[0]],
	};
	const upgraded = upgradeSave(old);
	expect(upgraded?.version).toBe(11);
	expect(upgraded?.company[0]?.character?.face).toEqual({});
	expect(upgraded?.company[1]?.character).toBeNull();
	const stored = {
		...save,
		company: [
			{
				...save.company[0],
				character: {
					...character,
					face: { nose: 3, chin: -0.456, jaw: Number.NaN, mouth: "1", ears: 1 },
				},
			},
		],
	};
	expect(upgradeSave(stored)?.company[0]?.character?.face).toEqual({
		nose: 1,
		chin: -0.46,
	});
});

test("a version 6 save turns each old hair tone index into the same colour, and drops broken colours", () => {
	const character = { name: "Varn", body: "man", worn: [], proportions: {} };
	const old = {
		...save,
		version: 6,
		company: [0, 4, 9].map((hairTone) => ({
			...save.company[0],
			character: { ...character, hairTone, eyeColour: "blue" },
		})),
	};
	const upgraded = upgradeSave(old);
	expect(upgraded?.version).toBe(11);
	expect(
		upgraded?.company.map(({ character }) => character?.hairColour),
	).toEqual(["#38281d", "#815835", undefined]);
	for (const { character } of upgraded?.company ?? []) {
		expect(character).not.toHaveProperty("hairTone");
		expect(character?.eyeColour).toBeUndefined();
	}
	const kept = {
		...save,
		company: [
			{
				...save.company[0],
				character: {
					...character,
					hairColour: "#E4E1DC",
					eyeColour: "#4a7bb0",
				},
			},
		],
	};
	expect(upgradeSave(kept)?.company[0]?.character).toMatchObject({
		hairColour: "#e4e1dc",
		eyeColour: "#4a7bb0",
	});
});

test("a version 7 save turns each old skin tone index into the closest palette tone, and keeps only known skin layers", () => {
	const character = { name: "Varn", body: "man", worn: [], proportions: {} };
	const old = {
		...save,
		version: 7,
		company: [0, 3, 5, 6].map((skin) => ({
			...save.company[0],
			character: {
				...character,
				skin,
				skinLayers: { freckles: 2, scar: "leg", bodyHair: 7 },
			},
		})),
	};
	const upgraded = upgradeSave(old);
	expect(upgraded?.version).toBe(11);
	expect(
		upgraded?.company.map(({ character }) => character?.skinColour),
	).toEqual(["#e9c09e", "#c08d7a", "#a87553", undefined]);
	for (const { character } of upgraded?.company ?? []) {
		expect(character).not.toHaveProperty("skin");
		expect(character?.skinLayers).toEqual({ freckles: 2 });
	}
	const kept = {
		...save,
		company: [
			{
				...save.company[0],
				character: {
					...character,
					skinColour: "#73492C",
					skinLayers: { freckles: 3, scar: "torso", bodyHair: 1 },
				},
			},
		],
	};
	expect(upgradeSave(kept)?.company[0]?.character).toMatchObject({
		skinColour: "#73492c",
		skinLayers: { freckles: 3, scar: "torso", bodyHair: 1 },
	});
});

afterEach(() => vi.unstubAllGlobals());

test("a new game saves and loads outside a secure context, where randomUUID is missing", () => {
	const store = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
	});
	vi.stubGlobal("crypto", {});
	expect(writeSave(save, "thistlewake")).toBe(true);
	expect(writeSave({ ...save, hour: 11 }, "thistlewake")).toBe(true);
	const slots = listSaves();
	expect(slots).toHaveLength(2);
	expect(new Set(slots.map(({ id }) => id)).size).toBe(2);
	expect(readSave(slots[1]?.id)).toEqual(save);
});

test("a version 8 save has no world seed and keeps the default world it always had", () => {
	const { worldSeed: _, ...kept } = save;
	const upgraded = upgradeSave({ ...kept, version: 8 });
	expect(upgraded?.version).toBe(11);
	expect(upgraded?.worldSeed).toBe(1);
	expect(upgraded?.company).toEqual(save.company);
});

test("a world seed survives writing and reading, and a damaged one falls back without costing the save", () => {
	const store = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
	});
	vi.stubGlobal("crypto", {});
	expect(writeSave({ ...save, worldSeed: 4294967295 }, "thistlewake")).toBe(
		true,
	);
	expect(readSave()?.worldSeed).toBe(4294967295);
	for (const damaged of [-1, 1.5, 2 ** 32, Number.NaN, "7", null]) {
		const upgraded = upgradeSave({ ...save, worldSeed: damaged });
		expect(upgraded?.worldSeed).toBe(1);
		expect(upgraded?.company).toEqual(save.company);
	}
});

test("an old save holding removed items loads without them", () => {
	const store = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
	});
	const inventory = startingInventory();
	// Stored before the company list: the upgrade and the item filter apply together.
	const old = {
		...version2,
		sheet: {
			hour: 10,
			profile: {} as never,
			inventory: {
				...inventory,
				items: [
					...inventory.items,
					{ id: "bow", kind: "bow", at: "rightHand" },
					{ id: "rope", kind: "rope", at: { x: 3, y: 0 } },
				],
			},
		},
		loot: [
			{
				id: "mill-chest",
				kind: "chest",
				offset: { x: 6, y: -5 },
				inventory: {
					width: 6,
					height: 4,
					items: [{ id: "c-rope", kind: "rope", at: { x: 0, y: 0 } }],
				},
			},
			{
				id: "abandoned-bag",
				kind: "bag",
				offset: { x: -4, y: 5 },
				inventory: {
					width: 4,
					height: 3,
					items: [{ id: "b-waterskin", kind: "waterskin", at: { x: 0, y: 0 } }],
				},
			},
		],
	};
	store.set(
		"kinfall.saves",
		JSON.stringify([
			{
				id: "old",
				save: old,
				savedAt: 1,
				kind: "manual",
				place: "thistlewake",
			},
		]),
	);
	const loaded = readSave("old");
	expect(loaded?.company[0]?.sheet?.inventory.items).toEqual(inventory.items);
	// The emptied chest stays, the emptied bag is gone.
	expect(
		loaded?.loot?.map(({ id, inventory }) => [id, inventory.items.length]),
	).toEqual([["mill-chest", 0]]);
});

test("a saved game can be renamed and deleted without touching the others", () => {
	const store = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
		removeItem: (key: string) => store.delete(key),
	});
	expect(writeSave(save, "thistlewake")).toBe(true);
	expect(writeSave({ ...save, hour: 11 }, "thistlewake")).toBe(true);
	const [newest, oldest] = listSaves();
	expect(renameSave(oldest?.id ?? "", "  Before the ford  ")).toBe(true);
	expect(listSaves().map(({ label }) => label)).toEqual([
		undefined,
		"Before the ford",
	]);
	expect(renameSave(oldest?.id ?? "", " ")).toBe(true);
	expect(listSaves()[1]?.label).toBeUndefined();
	expect(deleteSave(newest?.id ?? "")).toBe(true);
	expect(listSaves().map(({ id }) => id)).toEqual([oldest?.id]);
	expect(renameSave("legacy", "x")).toBe(false);
});

test("x10 survives a save round trip and older saves keep their speed", () => {
	const store = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
	});
	const session = {
		speed: 10 as const,
		selected: false,
		others: [],
		groups: [],
	};
	expect(writeSave({ ...save, session }, "thistlewake")).toBe(true);
	expect(readSave()?.session).toEqual(session);
	for (const speed of [0, 1, 2, 3] as const) {
		const older = { ...save, version: 8, session: { ...session, speed } };
		expect(upgradeSave(older)?.session?.speed).toBe(speed);
	}
});

test("the camera is kept in a save but never counts as progress", () => {
	const camera = {
		x: 1040,
		y: 1020,
		zoom: 30,
		yaw: 0.5,
		pitch: 0.6,
		free: true,
		attached: false,
	};
	expect(saveProgress({ ...save, camera })).toBe(saveProgress(save));
	expect(saveProgress({ ...save, camera: { ...camera, x: 1100 } })).toBe(
		saveProgress({ ...save, camera }),
	);
});

test("a resident in the session is kept by a save, and its changes are no progress", () => {
	const session = {
		speed: 1 as const,
		selected: false,
		others: [],
		groups: [],
	};
	const resident = createResident(4101, { x: 5, y: 5 }, 10);
	const kept: RegionSave = {
		...save,
		session: { ...session, resident: snapshotResident(resident) },
	};
	const stored = JSON.parse(JSON.stringify(kept));
	expect(upgradeSave(stored)?.session?.resident).toEqual(
		snapshotResident(resident),
	);
	stepResident(resident, 14);
	const later: RegionSave = {
		...save,
		session: { ...session, resident: snapshotResident(resident) },
	};
	expect(saveProgress(later)).toBe(saveProgress(kept));
	expect(
		upgradeSave({ ...stored, session: undefined })?.session,
	).toBeUndefined();
});

test("what the company has explored is kept by a save and walking on is progress; an older save has none", () => {
	const session = {
		speed: 1 as const,
		selected: false,
		others: [],
		groups: [],
	};
	const knowledge = createKnowledge();
	walkTo(knowledge, 7158, 3082);
	const kept: RegionSave = {
		...save,
		session: { ...session, explored: knowledgeToSave(knowledge) },
	};
	const stored = JSON.parse(JSON.stringify(kept));
	const loaded = upgradeSave(stored)?.session?.explored;
	expect(loaded).toEqual(knowledgeToSave(knowledge));
	const restored = knowledgeFromSave(loaded);
	expect(restored.explored.bits).toEqual(knowledge.explored.bits);
	expect(restored.places.get("furrow-market")).toBe("visited");
	walkTo(knowledge, 14336, -2575);
	const later: RegionSave = {
		...save,
		session: { ...session, explored: knowledgeToSave(knowledge) },
	};
	expect(saveProgress(later)).not.toBe(saveProgress(kept));
	// A save from before the map has no explored field: it loads and starts from the start knowledge.
	const older = upgradeSave({ ...stored, session })?.session;
	expect(older?.explored).toBeUndefined();
	expect(exploredCount(knowledgeFromSave(older?.explored).explored)).toBe(0);
});

test("a history delta survives an upgrade untouched, and a save without one stays without", () => {
	const delta = { version: 6, killed: [[3, 1]], joined: -1 };
	expect(upgradeSave({ ...save, history: delta })?.history).toEqual(delta);
	expect(upgradeSave(save)?.history).toBeUndefined();
});
