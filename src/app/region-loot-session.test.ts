import { beforeAll, expect, test } from "vitest";
import {
	berries,
	crop,
	gameCarcass,
	type LootContainer,
	regionLoot,
	skinCarcass,
} from "../../content/region-loot";
import type { Fruit } from "../render/bush-variation";
import type { Inventory } from "../sim/inventory";
import type { MapPoint } from "../sim/point";
import { itemMenuActions } from "../ui/character-sheet-model";
import type { lootHud } from "../ui/loot-hud";
import { fieldCharacterSession } from "./field-character-session";
import { regionLootSession, uniqueItems } from "./region-loot-session";

// The loot panel formats weights: load the number formatting data once, outside the per-test budget.
beforeAll(() =>
	new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(1),
);

function ground(start: Inventory, containers: LootContainer[] = []) {
	let pack = start;
	let panel:
		| { place(id: string, to: "box" | "pack"): boolean; takeAll(): void }
		| undefined;
	const positions = new Map<string, MapPoint>(
		containers.map((box) => [box.id, box.offset]),
	);
	const journal: string[] = [];
	let here = { x: 0, y: 0 };
	const ripe = new Map<string, Fruit>();
	const view = {
		lootMarkers: () => [],
		lootNear: () => true,
		lootPosition: (id: string) => positions.get(id),
		player: () => here,
			regionStart: { x: 0, y: 0 },
			lootGround: { height: () => 0, river: () => 100, inside: () => true },
		removeLoot: (id: string) => positions.delete(id),
		lootRipe: (id: string, shown: Fruit) => ripe.set(id, shown),
		interact: () => {},
		placeLoot: (id: string) => {
			positions.set(id, { ...here });
			return { ...here };
		},
	};
	const hud = {
		name: () => "",
		panel: {
			open: false,
			close: () => false,
			show: (spec: typeof panel) => {
				panel = spec;
			},
		},
		update: () => {},
	} as unknown as ReturnType<typeof lootHud>;
	const loot = regionLootSession(
		containers,
		() => ({ pack, packLimit: () => 30_000 }),
		{
			view: () => view,
			hud: () => hud,
			translator: () =>
				({ formatMessage: () => "", locale: "en" }) as unknown as ReturnType<
					Parameters<typeof regionLootSession>[2]["translator"]
				>,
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
		},
	);
	return {
		loot,
		containers,
		positions,
		journal,
		ripe,
		/** Hands control, and the loot, to another member's pack. */
		carry(next: Inventory) {
			pack = next;
		},
		walkTo(point: MapPoint) {
			here = point;
		},
		panel: () => panel,
	};
}

const pack = (): Inventory => ({
	width: 10,
	height: 6,
	items: [
		{ id: "rations", kind: "rations", at: { x: 0, y: 0 } },
		{ id: "bandages", kind: "bandages", at: { x: 3, y: 0 } },
		{ id: "boots", kind: "boots", at: "feet" },
	],
});

test("dropped items lie in one pile per spot and are saved with the region loot", () => {
	const inventory = pack();
	const { loot, containers, positions, journal, walkTo } = ground(inventory);
	expect(loot.drop("rations")).toBe(true);
	expect(loot.drop("boots")).toBe(true);
	walkTo({ x: 6, y: 0 });
	expect(loot.drop("bandages")).toBe(true);
	expect(loot.drop("missing")).toBe(false);
	expect(inventory.items).toEqual([]);
	expect(
		containers.map(({ id, kind, offset }) => ({ id, kind, offset })),
	).toEqual([
		{ id: "ground-1", kind: "item", offset: { x: 0, y: 0 } },
		{ id: "ground-2", kind: "item", offset: { x: 6, y: 0 } },
	]);
	expect(containers[0]?.inventory.items.map(({ kind }) => kind)).toEqual([
		"rations",
		"boots",
	]);
	expect([...positions.keys()]).toEqual(["ground-1", "ground-2"]);
	expect(journal).toEqual([
		"hudEventDropped sheetRations",
		"hudEventDropped sheetBoots",
		"hudEventDropped sheetBandages",
	]);
	expect(JSON.parse(JSON.stringify(containers))).toEqual(containers);
});

test("a dropped pile is picked up item by item and disappears once empty", () => {
	const inventory = pack();
	const { loot, containers, positions } = ground(inventory);
	loot.drop("rations");
	loot.drop("bandages");
	loot.act("ground-1", "take");
	expect(inventory.items.map(({ kind }) => kind)).toEqual(["boots", "rations"]);
	expect(containers).toHaveLength(1);
	loot.act("ground-1", "take");
	expect(inventory.items.map(({ kind }) => kind)).toEqual([
		"boots",
		"rations",
		"bandages",
	]);
	expect(containers).toEqual([]);
	expect(positions.size).toBe(0);
});

test("a bush is picked clean in one go, stays, and bears fruit again a day later", () => {
	const inventory = pack();
	const bush: LootContainer = {
		id: "bush",
		kind: "bush",
		offset: { x: 1, y: 0 },
		inventory: berries("bush"),
	};
	const { loot, containers, journal, ripe } = ground(inventory, [bush]);
	loot.frame(100);
	expect(ripe.get("bush")).toBe("ripe");
	loot.act("bush", "take");
	expect(inventory.items.filter(({ kind }) => kind === "berries")).toHaveLength(
		3,
	);
	expect(containers).toEqual([{ ...bush, regrowsAt: 124 }]);
	loot.frame(110);
	expect(ripe.get("bush")).toBe("bare");
	// Green berries show over the second half of the regrowth.
	loot.frame(123);
	expect(ripe.get("bush")).toBe("unripe");
	loot.act("bush", "take");
	loot.act("bush", "examine");
	loot.frame(124);
	expect(ripe.get("bush")).toBe("ripe");
	expect(bush.regrowsAt).toBeUndefined();
	expect(bush.inventory.items.map(({ id }) => id)).toEqual([
		"bush-berries-124-0",
		"bush-berries-124-1",
		"bush-berries-124-2",
	]);
	expect(journal).toEqual([
		"hudEventTook sheetBerries",
		"hudEventExamineBushBare",
		"hudEventExamineBushBare",
	]);
});

test("an herb patch is picked clean into herbs, says it is bare, and grows back with fresh herbs", () => {
	const inventory = pack();
	const patch: LootContainer = {
		id: "patch",
		kind: "herbs",
		offset: { x: 1, y: 0 },
		inventory: crop("patch", "herbs"),
	};
	const { loot, journal, ripe } = ground(inventory, [patch]);
	loot.frame(10);
	loot.act("patch", "examine");
	loot.act("patch", "take");
	expect(inventory.items.filter(({ kind }) => kind === "herbs")).toHaveLength(
		3,
	);
	loot.frame(20);
	expect(ripe.get("patch")).toBe("bare");
	loot.act("patch", "examine");
	loot.frame(70);
	expect(ripe.get("patch")).toBe("ripe");
	expect(patch.inventory.items[0]?.id).toBe("patch-herbs-70-0");
	expect(journal).toEqual([
		"hudEventExamineHerbs",
		"hudEventTook sheetHerbs",
		"hudEventExamineHerbsBare",
	]);
});

test("loot goes to the pack of the member in control, and a drop leaves the pack that held the item", () => {
	const first = pack();
	const second: Inventory = { width: 6, height: 4, items: [] };
	const { loot, containers, carry } = ground(first, regionLoot());
	carry(second);
	loot.act("dropped-sword", "take");
	expect(second.items.map(({ kind }) => kind)).toEqual(["sword"]);
	expect(first.items.map(({ kind }) => kind)).not.toContain("sword");
	expect(loot.drop("rations", first)).toBe(true);
	expect(first.items.map(({ kind }) => kind)).not.toContain("rations");
	expect(containers.some(({ id }) => id === "ground-1")).toBe(true);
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
	expect(offered("rations")).toEqual([{ action: "use" }, { action: "drop" }]);
	expect(inventory.move("hood", "head")).toBe(true);
	// The head is taken: equipping the helmet swaps it with the hood.
	expect(offered("helmet")).toEqual([
		{ action: "equip", slot: "head" },
		{ action: "drop" },
	]);
	expect(offered("boots")).toEqual([{ action: "unequip" }, { action: "drop" }]);
	expect(inventory.stow("boots")).toBe(true);
	expect(typeof inventory.items.find((item) => item.id === "boots")?.at).toBe(
		"object",
	);
	expect(offered("boots")).toEqual([
		{ action: "equip", slot: "feet" },
		{ action: "drop" },
	]);
	expect(inventory.drop("rations")).toBe(true);
	expect(dropped).toEqual(["rations"]);
});

test("an item id is never in two places through equip, take off, loot, drop and pick-up", () => {
	const session = fieldCharacterSession(
		null,
		10,
		undefined,
		() => 10,
		() => {},
	);
	const containers = regionLoot();
	const world = ground(session.pack, containers);
	const { inventory } = session.sheet(
		"Scout",
		() => ({ x: 0, y: 0 }),
		world.loot.drop,
	);
	const places = () => {
		const ids = [
			session.pack,
			...containers.map((box) => box.inventory),
		].flatMap(({ items }) => items.map(({ id }) => id));
		expect(new Set(ids).size).toBe(ids.length);
		return ids.length;
	};
	const total = places();
	expect(inventory.move("sword", "leftHand")).toBe(true);
	world.loot.act("dropped-sword", "take");
	expect(world.journal.at(-1)).toBe("hudEventTook sheetSword");
	// The right hand starts empty: hold the knife there, so the sword must wait for it.
	expect(inventory.move("knife", "rightHand")).toBe(true);
	expect(inventory.move("dropped-sword-sword", "rightHand")).toBe(false);
	expect(inventory.stow("knife")).toBe(true);
	expect(inventory.move("dropped-sword-sword", "rightHand")).toBe(true);
	expect(places()).toBe(total);
	world.loot.act("mill-chest", "open");
	world.panel()?.place("mill-chest-rations", "pack");
	world.panel()?.place("rations", "box");
	world.panel()?.takeAll();
	expect(places()).toBe(total);
	expect(inventory.drop("sword")).toBe(true);
	expect(inventory.drop("dropped-sword-sword")).toBe(true);
	expect(inventory.stow("sword")).toBe(false);
	expect(places()).toBe(total);
	const pile = containers.find((box) => box.id.startsWith("ground-"));
	world.loot.act(pile?.id ?? "", "take");
	world.loot.act(pile?.id ?? "", "take");
	expect(places()).toBe(total);
	expect(inventory.items.filter(({ kind }) => kind === "sword")).toHaveLength(
		2,
	);
});

test("a save holding the same item twice loads with one copy", () => {
	const pack: Inventory = {
		width: 10,
		height: 6,
		items: [
			{ id: "sword", kind: "sword", at: "rightHand" },
			{ id: "sword", kind: "sword", at: "leftHand" },
		],
	};
	const containers = regionLoot();
	containers[2]?.inventory.items.push({
		id: "sword",
		kind: "sword",
		at: { x: 0, y: 0 },
	});
	uniqueItems([pack], containers);
	expect(pack.items).toEqual([{ id: "sword", kind: "sword", at: "rightHand" }]);
	expect(containers[2]?.inventory.items.map(({ id }) => id)).toEqual([
		"dropped-sword-sword",
	]);
});

test("camp butchery removes whole game and leaves a skinned deer to the company", () => {
	const whole = gameCarcass("whole-deer", 2, { x: 1, y: 1 }, 8);
	const skinned = skinCarcass(
		gameCarcass("skinned-deer", 3, { x: 2, y: 1 }, 8),
	);
	const { loot, containers, positions } = ground(pack(), [whole, skinned]);

	expect(loot.takeGame(3)).toBe(false);
	expect(loot.takeGame(2)).toBe(true);
	expect(loot.takeGame(2)).toBe(false);
	expect(containers).toEqual([skinned]);
	expect([...positions.keys()]).toEqual([skinned.id]);
});
