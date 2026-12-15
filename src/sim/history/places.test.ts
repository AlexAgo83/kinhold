import { describe, expect, it } from "vitest";
import {
	bedsOf,
	type PlaceRecord,
	placeId,
	placeOf,
	placeRadius,
	placesNear,
} from "./places";

const cell = 100 * 256 + 100;
const village: PlaceRecord = {
	kind: "settlement",
	camp: 3,
	cell,
	tier: "village",
};
const hamlet: PlaceRecord = {
	kind: "settlement",
	camp: 4,
	cell,
	tier: "hamlet",
};
const ruin = (years: number): PlaceRecord => ({
	kind: "ruin",
	camp: 5,
	cell,
	years,
	peak: 30,
});

describe("the places of the history", () => {
	it("lays the same record out the same way every time", () => {
		expect(placeOf(village)).toEqual(placeOf(village));
		expect(placeOf(village).id).toBe(placeId(village));
	});

	it("gives a village a palisade and more houses than a hamlet, and a camp no buildings of its own", () => {
		const count = (record: PlaceRecord, kind: string) =>
			placeOf(record).pieces.filter((piece) => piece.kind === kind).length;
		expect(count(village, "post")).toBeGreaterThan(20);
		expect(count(hamlet, "post")).toBe(0);
		expect(count(village, "roof")).toBeGreaterThan(count(hamlet, "roof"));
		expect(
			placeOf({ kind: "settlement", camp: 1, cell, tier: "camp" }).pieces,
		).toEqual([]);
	});

	it("keeps a young ruin's walls tall and an old one's low, roofless, with a stele after three centuries", () => {
		const top = (years: number) =>
			Math.max(
				...placeOf(ruin(years))
					.pieces.filter((p) => p.kind === "wall")
					.map((p) => p.h),
				0,
			);
		expect(top(10)).toBeGreaterThan(top(280));
		expect(placeOf(ruin(10)).pieces.some((p) => p.kind === "roof")).toBe(false);
		expect(placeOf(ruin(10)).pieces.some((p) => p.kind === "stele")).toBe(
			false,
		);
		expect(placeOf(ruin(400)).pieces.some((p) => p.kind === "stele")).toBe(
			true,
		);
		const weathered = (years: number) => {
			const walls = placeOf(ruin(years)).pieces.filter(
				(p) => p.kind !== "hearth",
			);
			return walls.reduce((sum, p) => sum + p.age, 0) / walls.length;
		};
		expect(weathered(400)).toBeGreaterThan(weathered(10));
	});

	it("finds the records within the radius, nearest first", () => {
		const far: PlaceRecord = {
			kind: "ruin",
			camp: 9,
			cell: cell + 40,
			years: 5,
			peak: 9,
		};
		const here = placeOf(village).at;
		expect(placesNear([far, village], here).map((r) => r.camp)).toEqual([3]);
		expect(placeRadius).toBe(700);
	});

	it("puts beds on hut floors for a living place, and nowhere for a camp or a ruin", () => {
		const place = placeOf(hamlet);
		const beds = bedsOf(place, 6);
		expect(beds).toHaveLength(6);
		const walls = place.pieces.filter((piece) => piece.kind === "wall");
		// Each bed lies inside the ring of walls of some hut: a wall of its own hut stands within 3 m.
		for (const bed of beds)
			expect(
				walls.some(
					(wall) =>
						Math.hypot(
							place.at.x + wall.x - bed.x,
							place.at.y + wall.y - bed.y,
						) < 3,
				),
			).toBe(true);
		expect(bedsOf(placeOf({ ...hamlet, tier: "camp" }), 4)).toEqual([]);
		expect(bedsOf(placeOf(ruin(100)), 4)).toEqual([]);
		expect(bedsOf(place, 6)).toEqual(beds);
	});

	it("lists the huts of a living place with the walls and roofs they stand for", () => {
		const place = placeOf(village);
		expect(place.huts.length).toBeGreaterThanOrEqual(10);
		const roofs = place.pieces.filter((piece) => piece.kind === "roof");
		expect(roofs).toHaveLength(place.huts.length * 2);
		expect(placeOf(ruin(100)).huts).toEqual([]);
		expect(placeOf({ ...hamlet, tier: "camp" }).huts).toEqual([]);
		for (const hut of place.huts) expect(hut.size).toBeGreaterThan(0.8);
	});
});
