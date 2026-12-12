import { expect, test } from "vitest";
import {
	carcass,
	type LootContainer,
	lyingBody,
} from "../../content/region-loot";
import type { Inventory } from "../sim/inventory";
import type { lootHud } from "../ui/loot-hud";
import { bodyLoot } from "./region-body-loot";
import { regionLootSession } from "./region-loot-session";

/** A slain raider's body beside a member's pack: searching it opens the body loot, each move strips or dresses it. */
function searched(limit = 30_000) {
	const pack: Inventory = {
		width: 10,
		height: 6,
		items: [{ id: "bread", kind: "rations", at: { x: 0, y: 0 } }],
	};
	const body = carcass("carcass-0-11", 0, { x: 2, y: 0 }, 11, [
		{ kind: "sword", slot: "rightHand" },
		{ kind: "helmet", slot: "head" },
		"rations",
	]);
	const containers: LootContainer[] = [body];
	const worn: string[][] = [];
	let opened: ReturnType<typeof bodyLoot> | undefined;
	const loot = regionLootSession(
		containers,
		() => ({ pack, packLimit: () => limit }),
		{
			view: () => ({
				lootMarkers: () => [],
				lootNear: () => true,
				lootPosition: () => body.offset,
				player: () => ({ x: 0, y: 0 }),
				regionStart: { x: 0, y: 0 },
				lootGround: { height: () => 0, river: () => 100, inside: () => true },
				removeLoot: () => {},
				lootRipe: () => {},
				interact: () => {},
				placeLoot: () => ({ x: 0, y: 0 }),
			}),
			hud: () =>
				({
					panel: { open: false, close: () => false, show: () => {} },
					update: () => {},
				}) as unknown as ReturnType<typeof lootHud>,
			translator: () =>
				({ formatMessage: () => "", locale: "en" }) as unknown as ReturnType<
					Parameters<typeof regionLootSession>[2]["translator"]
				>,
			journal: () => {},
			searched: () => {},
			walk: () => {},
			stripped: (_dog, { items }) =>
				worn.push(
					items.flatMap(({ kind, at }) =>
						typeof at === "string" ? [kind] : [],
					),
				),
			body: (box, changed) => {
				opened = bodyLoot(
					"Body",
					box,
					() => ({ pack, packLimit: () => limit }),
					changed,
				);
			},
		},
	);
	loot.act(body.id, "search");
	return { loot, body, containers, pack, worn, opened: () => opened };
}

test("a raider's body lies on and opens beside the backpack, its worn pieces in their slots", () => {
	const { body, opened } = searched();
	expect(lyingBody(body)).toBe(true);
	expect(body.expiresAt).toBeUndefined();
	const sheet = opened();
	expect(sheet?.name).toBe("Body");
	expect(sheet?.inventory.items.map(({ kind, at }) => [kind, at])).toEqual([
		["sword", "rightHand"],
		["helmet", "head"],
		["rations", { x: 0, y: 0 }],
	]);
});

test("taking a worn piece strips the body, and an item laid back on it dresses it again", () => {
	const { opened, pack, worn } = searched();
	const sheet = opened();
	const helmet = "carcass-0-11-helmet-1";
	// Straight into the member's head slot, then back onto the body's.
	expect(sheet?.take(0, helmet, "head")).toBe(true);
	expect(pack.items.find(({ id }) => id === helmet)?.at).toBe("head");
	expect(worn.at(-1)).toEqual(["sword"]);
	expect(sheet?.give(0, helmet, "head")).toBe(true);
	expect(worn.at(-1)).toEqual(["sword", "helmet"]);
	// The body's ration goes to a free cell of the backpack.
	expect(sheet?.take(0, "carcass-0-11-rations-2", { x: 0, y: 2 })).toBe(true);
	expect(pack.items).toHaveLength(2);
});

test("the backpack takes nothing past what the member can carry", () => {
	const { opened, pack, worn } = searched(3000);
	const sheet = opened();
	// 1.8 kg of bread already: a 1.9 kg sword would overload the member.
	expect(sheet?.take(0, "carcass-0-11-sword-0", { x: 4, y: 0 })).toBe(false);
	expect(pack.items).toHaveLength(1);
	expect(worn).toEqual([]);
});

test("an emptied body stays on the field, marked, and does not rot away", () => {
	const { loot, opened, containers, body } = searched();
	const sheet = opened();
	for (const [id, to] of [
		["carcass-0-11-sword-0", { x: 4, y: 0 }],
		["carcass-0-11-helmet-1", "head"],
		["carcass-0-11-rations-2", { x: 0, y: 2 }],
	] as const)
		expect(sheet?.take(0, id, to)).toBe(true);
	expect(body.inventory.items).toEqual([]);
	loot.frame(11 + 24 * 10);
	expect(containers).toContain(body);
});
