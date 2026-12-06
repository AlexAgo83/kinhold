import { expect, test } from "vitest";
import type { LootContainer } from "../../content/region-loot";
import type { Inventory } from "../sim/inventory";
import type { MapPoint } from "../sim/point";
import { itemMenuActions } from "../ui/character-sheet-model";
import type { lootHud } from "../ui/loot-hud";
import { fieldCharacterSession } from "./field-character-session";
import { regionLootSession } from "./region-loot-session";

function ground(pack: Inventory) {
	const containers: LootContainer[] = [];
	const positions = new Map<string, MapPoint>();
	const journal: string[] = [];
	let here = { x: 0, y: 0 };
	const view = {
		lootMarkers: () => [],
		lootNear: () => true,
		lootPosition: (id: string) => positions.get(id),
		player: () => here,
		removeLoot: (id: string) => positions.delete(id),
		interact: () => {},
		placeLoot: (id: string) => {
			positions.set(id, { ...here });
			return { ...here };
		},
	};
	const hud = {
		panel: { open: false, close: () => false },
		update: () => {},
		name: () => "",
	} as unknown as ReturnType<typeof lootHud>;
	const loot = regionLootSession(containers, pack, () => 30_000, {
		view: () => view,
		hud: () => hud,
		translator: () => {
			throw new Error("No panel in this test");
		},
		journal: (message) =>
			journal.push(
				typeof message === "string"
					? message
					: // A stand-in catalog: the key, then the item's label key.
						message(((key: string, values?: { item?: string }) =>
							`${key} ${values?.item ?? ""}`.trim()) as never),
			),
		searched: () => {},
		walk: () => {},
	});
	return {
		loot,
		containers,
		positions,
		journal,
		walkTo(point: MapPoint) {
			here = point;
		},
	};
}

const pack = (): Inventory => ({
	width: 10,
	height: 6,
	items: [
		{ id: "rope", kind: "rope", at: { x: 0, y: 0 } },
		{ id: "herbs", kind: "herbs", at: { x: 2, y: 0 } },
		{ id: "boots", kind: "boots", at: "feet" },
	],
});

test("dropped items lie in one pile per spot and are saved with the region loot", () => {
	const inventory = pack();
	const { loot, containers, positions, journal, walkTo } = ground(inventory);
	expect(loot.drop("rope")).toBe(true);
	expect(loot.drop("boots")).toBe(true);
	walkTo({ x: 6, y: 0 });
	expect(loot.drop("herbs")).toBe(true);
	expect(loot.drop("missing")).toBe(false);
	expect(inventory.items).toEqual([]);
	expect(
		containers.map(({ id, kind, offset }) => ({ id, kind, offset })),
	).toEqual([
		{ id: "ground-1", kind: "item", offset: { x: 0, y: 0 } },
		{ id: "ground-2", kind: "item", offset: { x: 6, y: 0 } },
	]);
	expect(containers[0]?.inventory.items.map(({ kind }) => kind)).toEqual([
		"rope",
		"boots",
	]);
	expect([...positions.keys()]).toEqual(["ground-1", "ground-2"]);
	expect(journal).toEqual([
		"hudEventDropped sheetRope",
		"hudEventDropped sheetBoots",
		"hudEventDropped sheetHerbs",
	]);
	expect(JSON.parse(JSON.stringify(containers))).toEqual(containers);
});

test("a dropped pile is picked up item by item and disappears once empty", () => {
	const inventory = pack();
	const { loot, containers, positions } = ground(inventory);
	loot.drop("rope");
	loot.drop("herbs");
	loot.act("ground-1", "take");
	expect(inventory.items.map(({ kind }) => kind)).toEqual(["boots", "rope"]);
	expect(containers).toHaveLength(1);
	loot.act("ground-1", "take");
	expect(inventory.items.map(({ kind }) => kind)).toEqual([
		"boots",
		"rope",
		"herbs",
	]);
	expect(containers).toEqual([]);
	expect(positions.size).toBe(0);
});

test("the item menu offers use, equip or take off, and drop", () => {
	const session = fieldCharacterSession(
		null,
		10,
		undefined,
		() => 10,
		() => {},
	);
	const dropped: string[] = [];
	const { inventory } = session.sheet(
		"Scout",
		() => ({ x: 0, y: 0 }),
		(id) => dropped.push(id) > 0,
	);
	const offered = (id: string) => {
		const item = inventory.items.find((entry) => entry.id === id);
		if (!item) throw new Error(`Missing ${id}`);
		return itemMenuActions(inventory, item);
	};
	expect(offered("bandages")).toEqual([{ action: "use" }, { action: "drop" }]);
	expect(offered("helmet")).toEqual([
		{ action: "equip", slot: "head" },
		{ action: "drop" },
	]);
	expect(offered("rope")).toEqual([{ action: "drop" }]);
	expect(offered("boots")).toEqual([{ action: "unequip" }, { action: "drop" }]);
	expect(inventory.stow("boots")).toBe(true);
	expect(typeof inventory.items.find((item) => item.id === "boots")?.at).toBe(
		"object",
	);
	expect(offered("boots")).toEqual([
		{ action: "equip", slot: "feet" },
		{ action: "drop" },
	]);
	expect(inventory.drop("rope")).toBe(true);
	expect(dropped).toEqual(["rope"]);
});
