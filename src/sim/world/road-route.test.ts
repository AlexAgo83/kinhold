import { expect, test } from "vitest";
import { routeRiver } from "./river-route";

// A ridge across the straight way: high in the middle columns, low at one end of the ridge line.
const ridge = (column: number, row: number) =>
	column >= 4 && column <= 6 ? 10 + Math.abs(row - 2) * 30 : 0;

test("a road goes round a ridge by its lowest saddle instead of straight over it", () => {
	const path = routeRiver([0, 0], [2560, 0], ridge, true);
	const crossings = path.filter(([x]) => x > 900 && x < 1700);
	expect(crossings.length).toBeGreaterThan(0);
	// Row 2 is the saddle: the road leaves the straight line to reach it.
	expect(Math.max(...crossings.map(([, y]) => Math.abs(y)))).toBeGreaterThan(
		256,
	);
});

test("the same road is drawn every time", () => {
	expect(routeRiver([0, 0], [2560, 0], ridge, true)).toEqual(
		routeRiver([0, 0], [2560, 0], ridge, true),
	);
});
