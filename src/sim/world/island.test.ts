import { describe, expect, it } from "vitest";
import { islandLand, seaFloor, withSea } from "./island";
import { places } from "./world-plan";

describe("island", () => {
	it("keeps every place and the start square on land, for any seed", () => {
		for (const seed of [1, 4101, 9277, 123456789])
			for (const place of places)
				expect(islandLand(seed, place.x, place.y)).toBe(1);
	});

	it("keeps the whole start square dry land by the shore alone, with no exception of its own", () => {
		for (const seed of [4101, 9277])
			for (let x = -2048; x <= 4096; x += 512)
				for (let y = -2048; y <= 4096; y += 512)
					expect(islandLand(seed, x, y)).toBe(1);
	});

	it("is ocean at the corners of the plan and flat on its floor", () => {
		for (const seed of [4101, 9277]) {
			expect(islandLand(seed, -10200, -16300)).toBe(0);
			expect(withSea(seed, 22400, 16300, 300)).toBe(seaFloor);
		}
	});

	it("differs from one seed to the next and is stable for one", () => {
		const row = (seed: number) =>
			Array.from({ length: 40 }, (_, i) =>
				islandLand(seed, -10000 + i * 800, 9000),
			);
		expect(row(4101)).toEqual(row(4101));
		expect(row(4101)).not.toEqual(row(9277));
	});
});
