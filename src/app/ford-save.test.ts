import { afterEach, expect, test, vi } from "vitest";
import { startingInventory } from "../../content/field-inventory";
import { listSaves, type RegionSave, readSave, writeSave } from "./ford-save";

const save: RegionSave = {
	version: 2,
	scene: "region",
	region: "thistlewake",
	position: { x: 1030, y: 1030 },
	heading: 0,
	day: 1,
	hour: 10,
	character: null,
};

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

test("an old save holding removed items loads without them", () => {
	const store = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
	});
	const inventory = startingInventory();
	const old: RegionSave = {
		...save,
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
	expect(loaded?.sheet?.inventory.items).toEqual(inventory.items);
	// The emptied chest stays, the emptied bag is gone.
	expect(
		loaded?.loot?.map(({ id, inventory }) => [id, inventory.items.length]),
	).toEqual([["mill-chest", 0]]);
});
