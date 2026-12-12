import { expect, test } from "vitest";
import { createResident } from "../sim/resident";
import { snapshotResident } from "../sim/resident-save";
import { upgradeSave } from "./ford-save";

/** A version 9 save, as stored before the five garments were taken out: each rejected item beside a kept one. */
const version9 = () => ({
	version: 9,
	worldSeed: 7,
	scene: "region",
	region: "thistlewake",
	day: 2,
	hour: 9,
	selected: 0,
	company: [
		{
			position: { x: 1030, y: 1030 },
			heading: 0,
			character: {
				name: "Varn",
				body: "man",
				worn: ["tunic-shirt", "trousers-long", "boots-laced", "cloak"],
				proportions: {},
			},
			sheet: {
				hour: 9,
				profile: {},
				inventory: {
					width: 6,
					height: 6,
					items: [
						{ id: "a", kind: "hempShirt", at: { x: 0, y: 0 } },
						{ id: "b", kind: "sword", at: { x: 2, y: 0 } },
						{ id: "c", kind: "leatherMail", at: "torso" },
						{ id: "d", kind: "lacedBoots", at: "feet" },
						{ id: "e", kind: "braies", at: "legs" },
					],
				},
			},
		},
	],
	loot: [
		{
			id: "chest",
			kind: "chest",
			offset: { x: 3, y: 4 },
			inventory: {
				width: 4,
				height: 4,
				items: [
					{ id: "f", kind: "longTrousers", at: { x: 0, y: 0 } },
					{ id: "g", kind: "hempBreeches", at: { x: 2, y: 0 } },
					{ id: "h", kind: "rations", at: { x: 0, y: 2 } },
				],
			},
		},
	],
	session: {
		speed: 1,
		selected: false,
		others: [],
		groups: [],
		residents: [snapshotResident(createResident(4101, { x: 5, y: 5 }, 10))],
		pack: {
			dogs: [],
			spawnedOn: 1,
			seen: false,
			clock: 0,
			stances: [],
			fallen: [],
			memberNext: [],
		},
	},
});

const upgraded = () => {
	const save = upgradeSave(JSON.parse(JSON.stringify(version9())));
	if (!save) throw new Error("The version 9 save did not load");
	return save;
};

test("a version 9 save loads as version 11, moved to the generated start", () => {
	expect(upgraded().version).toBe(11);
	expect(upgraded().moved).toBe(true);
});

test("a rejected item in a member's pack grid is dropped and the kept ones stay where they were", () => {
	const items = upgraded().company[0]?.sheet?.inventory.items ?? [];
	expect(items.find(({ id }) => id === "a")).toBeUndefined();
	expect(items.find(({ id }) => id === "b")).toEqual({
		id: "b",
		kind: "sword",
		at: { x: 2, y: 0 },
	});
});

test("a rejected item in a worn slot leaves the slot empty, and a kept worn item stays", () => {
	const items = upgraded().company[0]?.sheet?.inventory.items ?? [];
	expect(items.map(({ at }) => at)).not.toContain("torso");
	expect(items.map(({ at }) => at)).not.toContain("feet");
	expect(items.find(({ at }) => at === "legs")?.kind).toBe("braies");
	expect(items.map(({ id }) => id)).toEqual(["b", "e"]);
});

test("a figure drops the rejected garments from its worn list and keeps the others", () => {
	expect(upgraded().company[0]?.character?.worn).toEqual(["cloak"]);
});

test("a loot container drops the rejected items and keeps the rest", () => {
	expect(upgraded().loot?.[0]?.inventory.items).toEqual([
		{ id: "h", kind: "rations", at: { x: 0, y: 2 } },
	]);
});

test("residents and the wandering bands hold no items in a save and come through unchanged", () => {
	const before = version9().session;
	const after = upgraded().session;
	expect(after?.residents).toEqual(before.residents);
	expect(after?.pack).toEqual(before.pack);
});
