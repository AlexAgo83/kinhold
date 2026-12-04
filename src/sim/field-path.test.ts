import { describe, expect, it } from "vitest";
import { findFieldPath } from "./field-path";

describe("findFieldPath", () => {
	it("walks around a wall instead of stopping against it", () => {
		const wall = ({ x, y }: { x: number; y: number }) => !(x === 5 && y <= 8);
		const path = findFieldPath({ x: 2, y: 2 }, { x: 8, y: 2 }, 12, 12, wall);
		expect(path.at(-1)).toEqual({ x: 8, y: 2 });
		expect(path.every(wall)).toBe(true);
		expect(path.some(({ y }) => y > 8)).toBe(true);
	});
	it("stops at the nearest reachable cell when the goal is blocked", () => {
		const river = ({ x }: { x: number }) => x < 6;
		const path = findFieldPath({ x: 1, y: 1 }, { x: 9, y: 1 }, 12, 4, river);
		expect(path.at(-1)).toEqual({ x: 5, y: 1 });
	});
});
