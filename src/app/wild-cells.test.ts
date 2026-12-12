import { expect, test } from "vitest";
import { wild } from "./region-wild-loot";
import {
	cellMark,
	cellsAround,
	chestCell,
	isCellLoot,
	plantCell,
	wildCell,
} from "./wild-cells";

const anywhere = () => true;

test("the same seed and cell always give the same loot, with stable ids", () => {
	const lay = (seed: number) =>
		Array.from({ length: 40 }, (_, index) =>
			wildCell(
				seed,
				"plants",
				12 + (index % 8),
				-9 - Math.floor(index / 8),
				anywhere,
			),
		);
	const a = lay(7);
	expect(lay(7)).toEqual(a);
	expect(lay(8)).not.toEqual(a);
	const boxes = a.flat();
	expect(boxes.length).toBeGreaterThan(10);
	for (const box of boxes) {
		expect(isCellLoot(box.id)).toBe(true);
		expect(box.id).toContain(cellMark);
	}
});

test("over many cells plants and chests appear at their chances, inside their cell and outside the start ring", () => {
	let bushes = 0;
	let herbs = 0;
	let chests = 0;
	const cells = 400;
	for (let index = 0; index < cells; index++) {
		const cx = 6 + (index % 20);
		const cy = -3 - Math.floor(index / 20);
		for (const box of wildCell(3, "plants", cx, cy, anywhere)) {
			if (box.kind === "bush") bushes++;
			if (box.kind === "herbs") herbs++;
			expect(Math.floor(box.offset.x / plantCell)).toBe(cx);
			expect(Math.floor(box.offset.y / plantCell)).toBe(cy);
			expect(Math.hypot(box.offset.x, box.offset.y)).toBeGreaterThan(
				wild.radius,
			);
		}
		chests += wildCell(3, "chests", cx, cy, anywhere).length;
	}
	// 0.45, 0.35 and 0.5 of 400 cells, within a generous margin.
	expect(bushes).toBeGreaterThan(cells * 0.3);
	expect(bushes).toBeLessThan(cells * 0.6);
	expect(herbs).toBeGreaterThan(cells * 0.2);
	expect(herbs).toBeLessThan(cells * 0.5);
	expect(chests).toBeGreaterThan(cells * 0.35);
	expect(chests).toBeLessThan(cells * 0.65);
});

test("nothing lies where the ground does not fit, and nothing within the start ring", () => {
	let water = 0;
	for (let cx = 5; cx < 25; cx++)
		for (let cy = 5; cy < 25; cy++)
			water += wildCell(5, "plants", cx, cy, () => false).length;
	expect(water).toBe(0);
	for (let cx = -3; cx <= 3; cx++)
		for (let cy = -3; cy <= 3; cy++)
			for (const box of wildCell(5, "plants", cx, cy, anywhere))
				expect(Math.hypot(box.offset.x, box.offset.y)).toBeGreaterThan(
					wild.radius,
				);
});

test("a chest holds a few things drawn from the wild table", () => {
	for (let cx = 20; cx < 60; cx++) {
		for (const box of wildCell(9, "chests", cx, 20, anywhere)) {
			expect(box.kind).toBe("chest");
			expect(box.inventory.items.length).toBeGreaterThanOrEqual(1);
			expect(box.inventory.items.length).toBeLessThanOrEqual(5);
		}
	}
	expect(chestCell).toBeGreaterThan(plantCell);
});

test("the cells round a point cover the disc and nothing far from it", () => {
	const cells = cellsAround({ x: 1000, y: 1000 }, 240, plantCell);
	expect(cells.length).toBeGreaterThan(40);
	for (const { cx, cy } of cells) {
		const centre = { x: (cx + 0.5) * plantCell, y: (cy + 0.5) * plantCell };
		expect(Math.hypot(centre.x - 1000, centre.y - 1000)).toBeLessThanOrEqual(
			240 + plantCell,
		);
	}
});
