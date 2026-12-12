import { expect, test } from "vitest";
import { accumulate, carveNetwork, fill, type Network } from "./erosion";

const side = 33;
const cell = 16;
const grid = { first: 0, cell: 8, side: 65 };
const net: Network = {
	water: 6,
	depthPerRoot: 0.7,
	deepest: 2.5,
	convergence: 1.6,
	flooded: 0.4,
	floodFade: 1,
	edgeFade: 2,
	headWidth: 5,
	widthPerRoot: 0.9,
	widest: 12,
	meander: 5,
};

/** A valley: two slopes falling to a line along x = 256 m, which itself falls to the south edge. */
function valley(): Float64Array {
	const height = new Float64Array(side * side);
	for (let row = 0; row < side; row++)
		for (let column = 0; column < side; column++)
			height[row * side + column] =
				Math.abs(column - 16) * 0.8 + (side - 1 - row) * 0.5;
	return height;
}

test("filling leaves no pit: every cell but the edge drains to a lower neighbour", () => {
	const height = valley();
	height[10 * side + 10] = -5;
	const { filled, order } = fill(height, side);
	const { target } = accumulate(filled, side, order);
	for (let row = 1; row < side - 1; row++)
		for (let column = 1; column < side - 1; column++)
			expect(target[row * side + column]).toBeGreaterThanOrEqual(0);
});

test("a network cuts its channel along the valley floor, deeper downstream, the same for the same seed", () => {
	const field = new Float64Array(grid.side * grid.side);
	carveNetwork(7, valley(), side, cell, net, grid, field);
	// The floor runs along x = 256 m, column 32 of the 8 m grid: cut there, not on the slopes far from it.
	const at = (x: number, y: number) =>
		field[(y / 8) * grid.side + x / 8] as number;
	expect(at(256, 400)).toBeGreaterThan(0.5);
	expect(at(256, 400)).toBeGreaterThan(at(256, 160));
	expect(at(64, 400)).toBe(0);
	const again = new Float64Array(grid.side * grid.side);
	carveNetwork(7, valley(), side, cell, net, grid, again);
	expect(again).toEqual(field);
});
