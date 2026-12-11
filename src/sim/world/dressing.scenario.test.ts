import { expect, test } from "vitest";
import { createDressing } from "./dressing";
import {
	riverDistanceSquared,
	roadDistanceSquared,
	waterways,
} from "./polylines";

test("no plant grows in a river channel or on a road bed, and the baked square keeps its own", () => {
	const seed = 7;
	const dressing = createDressing(seed);
	const waters = waterways(seed);
	const cases = [
		{ index: waters.rivers, near: riverDistanceSquared },
		{ index: waters.roads, near: roadDistanceSquared },
	];
	let outside = 0;
	for (const { index, near } of cases) {
		for (let at = 0; at < index.segments.length; at += 4) {
			const x =
				((index.segments[at] as number) + (index.segments[at + 2] as number)) /
				2;
			const y =
				((index.segments[at + 1] as number) +
					(index.segments[at + 3] as number)) /
				2;
			const inside = x > -2048 && x < 4096 && y > -2048 && y < 4096;
			if (inside) {
				expect(dressing.blocked(x, y)).toBe(false);
				continue;
			}
			expect(near(waters, x, y)).toBeLessThan(1);
			expect(dressing.blocked(x, y)).toBe(true);
			outside++;
		}
	}
	expect(outside).toBeGreaterThan(20);
});
