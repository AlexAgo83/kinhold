import { expect, test } from "vitest";
import { coveredCells, visibleIndices } from "./horizon-cover";

const grid = { minX: -100, minZ: -100, step: 10, segments: 20 };
const count = (cells: Uint8Array) => cells.reduce((sum, cell) => sum + cell, 0);

test("a ready tile hides exactly the cells inside it", () => {
	const hidden = coveredCells(grid, [{ minX: 0, minZ: 0, size: 50 }]);
	expect(count(hidden)).toBe(25);
	// Cell (row 10, column 10) starts at 0, 0: inside; cell (row 9, column 10) starts at 0, -10: outside.
	expect(hidden[10 * 20 + 10]).toBe(1);
	expect(hidden[9 * 20 + 10]).toBe(0);
	expect(hidden[10 * 20 + 15]).toBe(0);
});

test("a tile that cuts a cell leaves that cell drawn, and no tile hides nothing", () => {
	expect(count(coveredCells(grid, [{ minX: 5, minZ: 5, size: 30 }]))).toBe(4);
	expect(count(coveredCells(grid, []))).toBe(0);
});

test("a tile past the grid's edge only hides the cells that exist", () => {
	const hidden = coveredCells(grid, [{ minX: 80, minZ: 80, size: 100 }]);
	expect(count(hidden)).toBe(4);
});

test("the visible indices keep the triangles of the cells left drawn, in order", () => {
	const small = { minX: 0, minZ: 0, step: 1, segments: 2 };
	const full = Array.from({ length: 24 }, (_, i) => i);
	const hidden = coveredCells(small, [{ minX: 0, minZ: 0, size: 1 }]);
	expect([...visibleIndices(full, hidden)]).toEqual(full.slice(6));
});
