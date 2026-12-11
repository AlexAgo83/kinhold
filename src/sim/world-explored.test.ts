import { describe, expect, it } from "vitest";
import {
	createExplored,
	exploredCount,
	exploredFromSave,
	exploredToSave,
	isExplored,
	markExplored,
} from "./world-explored";

describe("the exploration mask", () => {
	it("starts empty and marks the tile a member stands in", () => {
		const explored = createExplored();
		expect(exploredCount(explored)).toBe(0);
		// Tile column 10, row 16 of the mask: x 0..1024 is tile 0, the plan starts at tile -10.
		expect(markExplored(explored, 512, 512, 0)).toBe(1);
		expect(isExplored(explored, 10, 16)).toBe(true);
		expect(isExplored(explored, 11, 16)).toBe(false);
		expect(markExplored(explored, 700, 300, 0)).toBe(0);
	});

	it("marks the neighbours whose edge lies within reach, four at a corner", () => {
		const explored = createExplored();
		expect(markExplored(explored, 1000, 1000)).toBe(4);
		expect(exploredCount(explored)).toBe(4);
		expect(markExplored(explored, 512, 512)).toBe(0);
	});

	it("never marks outside the plan and keeps the edge tiles", () => {
		const explored = createExplored();
		expect(markExplored(explored, -50000, 0)).toBe(0);
		expect(markExplored(explored, 0, 99999)).toBe(0);
		expect(markExplored(explored, -10240, -16384)).toBe(1);
		expect(isExplored(explored, 0, 0)).toBe(true);
		expect(markExplored(explored, 22527, 16383, 0)).toBe(1);
		expect(isExplored(explored, 31, 31)).toBe(true);
		expect(isExplored(explored, 32, 31)).toBe(false);
	});

	it("round-trips through 256 hex digits and refuses a damaged field", () => {
		const explored = createExplored();
		markExplored(explored, 5000, -3000);
		markExplored(explored, 22000, 15000);
		const saved = exploredToSave(explored);
		expect(saved).toHaveLength(256);
		expect(exploredFromSave(saved)?.bits).toEqual(explored.bits);
		expect(exploredFromSave(saved.slice(1))).toBeUndefined();
		expect(exploredFromSave(`${saved.slice(2)}zz`)).toBeUndefined();
		expect(exploredFromSave(12)).toBeUndefined();
		expect(exploredFromSave(undefined)).toBeUndefined();
	});
});
