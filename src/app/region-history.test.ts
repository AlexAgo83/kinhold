import { describe, expect, it } from "vitest";
import { pointOf, type Settlement } from "../sim/history/live";
import { regionHistory } from "./region-history";

const cell = 128 * 256 + 100;
const settlement: Settlement = {
	camp: 4,
	cell,
	faction: 3,
	people: Array.from({ length: 6 }, (_, id) => ({
		camp: 4,
		cell,
		id,
		role: id % 2 ? 1 : 2,
		skills: [50, 50, 50, 50],
		age: 20 + id,
		faction: 3,
	})),
};

describe("the history in the region scene", () => {
	it("makes characters of the people near the player and lets them fall back when the player leaves", () => {
		let player = pointOf(cell);
		const history = regionHistory({
			worldSeed: 11,
			hours: () => 8,
			player: () => player,
			run: false,
		});
		history.settle([settlement]);
		history.step();
		const views = history.views();
		expect(views.length).toBe(5);
		expect(history.materialised()).toEqual([4]);
		// Their own indexes, away from the company camp's, and the ages of the records.
		expect(views.every(({ index }) => index >= 1000)).toBe(true);
		player = pointOf(cell + 60);
		history.step();
		expect(history.views()).toEqual([]);
		expect(history.materialised()).toEqual([]);
	});

	it("never brings back a person the delta marks as killed", () => {
		const history = regionHistory({
			worldSeed: 11,
			hours: () => 8,
			player: () => pointOf(cell),
			killed: (camp, id) => camp === 4 && id < 2,
			run: false,
		});
		history.settle([settlement]);
		history.step();
		expect(history.views().length).toBe(4);
	});
});
