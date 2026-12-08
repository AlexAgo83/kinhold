import { expect, test } from "vitest";
import { regionLoot } from "../../content/region-loot";
import { chestTable, groundFits, wild, wildLoot } from "./region-wild-loot";

const anywhere = () => true;
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) =>
	Math.hypot(a.x - b.x, a.y - b.y);

test("one seed always lays the same loot, another seed lays it elsewhere", () => {
	expect(wildLoot(7, anywhere)).toEqual(wildLoot(7, anywhere));
	expect(wildLoot(8, anywhere)).not.toEqual(wildLoot(7, anywhere));
});

test("plants keep apart from all loot, chests from each other, and a few plants grow near the start", () => {
	const loot = wildLoot(11, anywhere);
	const all = [...regionLoot(), ...loot];
	for (const box of loot) {
		const others = all.filter((other) => other !== box);
		expect(
			Math.min(...others.map((other) => gap(other.offset, box.offset))),
		).toBeGreaterThanOrEqual(wild.plantGap);
		expect(Math.hypot(box.offset.x, box.offset.y)).toBeLessThanOrEqual(
			wild.radius,
		);
	}
	const chests = loot.filter(({ kind }) => kind === "chest");
	expect(chests).toHaveLength(wild.chests);
	for (const chest of chests)
		for (const other of chests)
			if (other !== chest)
				expect(gap(chest.offset, other.offset)).toBeGreaterThanOrEqual(
					wild.chestGap,
				);
	for (const kind of ["bush", "herbs"] as const)
		expect(
			loot.filter(
				(box) =>
					box.kind === kind &&
					Math.hypot(box.offset.x, box.offset.y) <= wild.near,
			),
		).toHaveLength(wild.nearPlants);
});

test("loot lies only where the ground fits, and chests hold equipment from the table", () => {
	const loot = wildLoot(3, ({ x }) => x > 0);
	expect(loot.length).toBeGreaterThan(20);
	expect(loot.every(({ offset }) => offset.x > 0)).toBe(true);
	for (const chest of loot.filter(({ kind }) => kind === "chest")) {
		expect(chest.inventory.items.length).toBeGreaterThanOrEqual(3);
		for (const { kind } of chest.inventory.items)
			expect(chestTable).toContain(kind);
	}
	expect(new Set(loot.map(({ id }) => id)).size).toBe(loot.length);
});

test("ground fits when dry, gentle and inside the region", () => {
	const flat = { height: () => 0, river: () => 50, inside: () => true };
	expect(groundFits({ x: 0, y: 0 }, flat)).toBe(true);
	expect(groundFits({ x: 0, y: 0 }, { ...flat, river: () => 3 })).toBe(false);
	expect(groundFits({ x: 0, y: 0 }, { ...flat, inside: () => false })).toBe(
		false,
	);
	expect(groundFits({ x: 0, y: 0 }, { ...flat, height: (x) => x * 0.3 })).toBe(
		true,
	);
	expect(groundFits({ x: 0, y: 0 }, { ...flat, height: (x) => x * 0.5 })).toBe(
		false,
	);
});
