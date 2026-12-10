import { describe, expect, it } from "vitest";
import {
	biomeAt,
	biomePolygons,
	insidePlan,
	places,
	tileColumns,
	tileMinX,
	tileOf,
	tileRows,
} from "./world-plan";

describe("the world plan", () => {
	it("cuts the Broad into 32 by 32 tiles numbered like the baked ones", () => {
		expect(tileColumns).toBe(32);
		expect(tileRows).toBe(32);
		expect(tileMinX).toBe(-10);
		expect(tileOf(-10240, -16384)).toEqual({ x: -10, y: -16 });
		expect(tileOf(22527, 16383)).toEqual({ x: 21, y: 15 });
		expect(tileOf(1030, 1030)).toEqual({ x: 1, y: 1 });
		expect(insidePlan(22528, 0)).toBe(false);
		expect(insidePlan(-10240, -16384)).toBe(true);
	});

	it("keeps the corners of the three drawn biomes", () => {
		expect(biomePolygons.lanternfell).toHaveLength(8);
		expect(biomePolygons.saltmeadow).toHaveLength(7);
		expect(biomePolygons["ochre-steps"]).toHaveLength(6);
	});

	it("puts each place in the biome the plan gives it", () => {
		const biomeOf = Object.fromEntries(
			places.map((place) => [place.id, biomeAt(place.x, place.y)]),
		);
		expect(biomeOf).toEqual({
			lanternfell: "lanternfell",
			"furrow-market": "thistlewake",
			"salt-post": "saltmeadow",
			"the-close": "saltmeadow",
			"prisers-hideout": "ochre-steps",
			"dust-teeth-camps": "ochre-steps",
			"thistlewake-ford": "thistlewake",
		});
	});
});
