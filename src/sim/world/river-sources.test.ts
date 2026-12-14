import { beforeAll, describe, expect, it } from "vitest";
import { islandLand } from "./island";
import { joinTargets } from "./polylines";
import { seededRivers } from "./river-sources";
import { coldLakeOf } from "./seed-places";

/** A stand-in ground that falls from the middle of the island to the sea, so every river has a way down. */
const ground = (x: number, y: number) => 600 - Math.hypot(x - 6144, y) / 25;

// Built once per seed outside the timed tests: the seed's layout of the biomes, where it puts the places and the
// lake, and the rivers routed round them (M-2245).
beforeAll(() => {
	for (const seed of [4101, 9277, 123456789]) coldLakeOf(seed);
});

describe("seeded rivers", () => {
	it("rise on land and end on the Great river or the coast", () => {
		for (const seed of [4101, 9277, 123456789]) {
			const rivers = seededRivers(seed, ground, joinTargets);
			expect(rivers.length).toBeLessThanOrEqual(8);
			for (const { line, join } of rivers) {
				const [first, last] = [line[0], line[line.length - 1]] as [
					readonly [number, number],
					readonly [number, number],
				];
				expect(islandLand(seed, first[0], first[1])).toBe(1);
				if (join === undefined)
					expect(islandLand(seed, last[0], last[1])).toBeLessThan(0.5);
				else
					expect(
						joinTargets.some(
							({ key, point }) =>
								key === join && point[0] === last[0] && point[1] === last[1],
						),
					).toBe(true);
			}
		}
	});

	it("is stable for one seed and differs between seeds", () => {
		const draw = (seed: number) =>
			JSON.stringify(seededRivers(seed, ground, joinTargets));
		expect(draw(4101)).toBe(draw(4101));
		expect(draw(4101)).not.toBe(draw(9277));
	});
});
