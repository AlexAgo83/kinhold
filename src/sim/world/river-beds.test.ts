import { beforeAll, expect, test } from "vitest";
import { coarseHeightAt, nearLake, riverBeds } from "./coarse-field";
import { fade, riverSegments, waterways } from "./polylines";

const seeds = [1, 7, 12345];

// Building the rivers of a seed routes them over the ground, once; the first test to need them would pay for it.
beforeAll(() => {
	for (const seed of seeds) waterways(seed);
});

test.each(seeds)(
	"the bed of every river falls away from its divide, in both directions (seed %i)",
	(seed) => {
		{
			const { start, end, lines } = riverBeds(seed);
			for (const { first, count, divide } of lines) {
				const nodes = [
					...Array.from(
						{ length: count },
						(_, n) => start[first + n] as number,
					),
					end[first + count - 1] as number,
				];
				for (let n = 1; n < nodes.length; n++) {
					if (n <= divide)
						expect(nodes[n]).toBeGreaterThanOrEqual(nodes[n - 1] as number);
					else expect(nodes[n]).toBeLessThanOrEqual(nodes[n - 1] as number);
				}
			}
		}
	},
);

test.each(seeds)(
	"the ground on a river's line never rises away from its divide, beyond the start square and the lake (seed %i)",
	(seed) => {
		{
			const segments = riverSegments(waterways(seed));
			const { lines } = riverBeds(seed);
			let samples = 0;
			let climbs = 0;
			for (const { first, count, divide } of lines) {
				const heights: (number | undefined)[] = [];
				for (let n = 0; n <= count; n++) {
					const at =
						n === count ? (first + count - 1) * 4 + 2 : (first + n) * 4;
					const x = segments[at] as number;
					const y = segments[at + 1] as number;
					heights.push(
						fade(x, y) < 1 || nearLake(x, y)
							? undefined
							: coarseHeightAt(seed, x, y),
					);
				}
				for (let n = 1; n <= count; n++) {
					const here = heights[n];
					const before = heights[n - 1];
					if (here === undefined || before === undefined) continue;
					samples++;
					// Away from the divide: downstream after it, upstream before it.
					if (n > divide ? here > before + 0.5 : before > here + 0.5) climbs++;
				}
			}
			expect(samples).toBeGreaterThan(40);
			expect(climbs).toBe(0);
		}
	},
);
