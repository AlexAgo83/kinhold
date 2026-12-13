import { expect, test } from "vitest";
import { cutAtCoast } from "./road-coast";

const sea = (x: number) => x > 1000;

test("a road on land is returned whole", () => {
	const line: [number, number][] = [
		[0, 0],
		[400, 0],
		[900, 0],
	];
	expect(cutAtCoast(line, (x) => sea(x))).toEqual([line]);
});

test("a road that reaches the sea ends at the shore, and the part in the sea is gone", () => {
	const runs = cutAtCoast(
		[
			[0, 0],
			[800, 0],
			[3000, 0],
		],
		(x) => sea(x),
	);
	expect(runs).toHaveLength(1);
	const last = runs[0]?.at(-1);
	expect(last?.[0]).toBeCloseTo(1000, 1);
});

test("a road that starts in the sea begins at the shore, and one that crosses an inlet is two runs", () => {
	const west = cutAtCoast(
		[
			[-3000, 0],
			[-500, 0],
		],
		(x) => x < -1000,
	);
	expect(west[0]?.[0]?.[0]).toBeCloseTo(-1000, 1);
	const inlet = cutAtCoast(
		[
			[0, 0],
			[3000, 0],
		],
		(x) => x > 1000 && x < 2000,
	);
	expect(inlet).toHaveLength(2);
	expect(inlet[1]?.[0]?.[0]).toBeCloseTo(2000, 1);
});
