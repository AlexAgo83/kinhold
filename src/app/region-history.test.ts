import { describe, expect, it } from "vitest";
import { historyVersion } from "../sim/history/delta";
import { pointOf, type Settlement } from "../sim/history/live";
import { regionHistory } from "./region-history";

const cell = 128 * 256 + 100;
const settlement: Settlement = {
	camp: 4,
	cell,
	faction: 3,
	tier: "hamlet",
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
			saved: {
				version: historyVersion,
				killed: [
					[4, 0],
					[4, 1],
				],
				joined: -1,
			},
			run: false,
		});
		history.settle([settlement]);
		history.step();
		expect(history.views().length).toBe(4);
	});
});

describe("the delta the scene keeps", () => {
	const make = (saved?: unknown) =>
		regionHistory({
			worldSeed: 11,
			hours: () => 8,
			player: () => pointOf(cell),
			saved,
			run: false,
		});

	it("has nothing to save until the player changes something", () => {
		expect(make().snapshot()).toBeUndefined();
	});

	it("keeps a delta saved under another history version as it was, and applies none of it", () => {
		const old = { version: historyVersion - 1, killed: [[4, 0]], joined: 4 };
		const history = make(old);
		history.settle([settlement]);
		history.step();
		expect(history.views().length).toBe(5);
		expect(history.snapshot()).toEqual({ ...old, seen: [], recruited: [] });
	});

	it("reads a delta from a save through JSON and applies it", () => {
		const saved = JSON.parse(
			JSON.stringify({
				version: historyVersion,
				killed: [
					[4, 0],
					[4, 1],
					[4, 2],
					[4, 3],
				],
				joined: -1,
			}),
		);
		const history = make(saved);
		history.settle([settlement]);
		history.step();
		expect(history.views().length).toBe(2);
		expect(history.snapshot()?.killed.length).toBe(4);
	});

	it("names a settlement on the map only once the player came near it, or all of them with no fog", () => {
		let player = pointOf(cell + 2000);
		const history = regionHistory({
			worldSeed: 11,
			hours: () => 8,
			player: () => player,
			run: false,
		});
		history.settle([settlement]);
		history.step();
		expect(history.named(false)).toEqual([]);
		expect(history.named(true)).toHaveLength(1);
		player = pointOf(cell);
		history.step();
		// Leaving again keeps it known, and the save keeps it.
		player = pointOf(cell + 2000);
		history.step();
		const [known] = history.named(false);
		expect(known?.name).toMatch(/^[A-Z][a-z]+$/);
		expect(history.snapshot()?.seen).toEqual([4]);
	});

	it("lays the body and gear of a history resident that dies, and kills its record", () => {
		let hours = 8;
		const fell: { index: number; items: number }[] = [];
		const history = regionHistory({
			worldSeed: 11,
			hours: () => hours,
			player: () => pointOf(cell),
			fell: (index, _at, items) => fell.push({ index, items: items.length }),
			run: false,
		});
		history.settle([settlement]);
		history.step();
		// Nothing to eat in an empty world: given days, the camp starves.
		for (let day = 0; day < 40 && fell.length === 0; day++) {
			hours += 24;
			history.step();
		}
		expect(fell.length).toBeGreaterThan(0);
		expect(fell[0]?.index).toBeGreaterThanOrEqual(1000);
		expect(history.snapshot()?.killed.length).toBe(fell.length);
	});

	it("sleeps the people of a settlement with huts on a hut floor, away from the fire", () => {
		const history = regionHistory({
			worldSeed: 11,
			hours: () => 8,
			player: () => pointOf(cell),
			run: false,
		});
		history.settle([settlement]);
		history.step();
		const fire = pointOf(cell);
		const beds = history.views().map(({ bed }) => bed);
		expect(beds.length).toBeGreaterThan(0);
		for (const bed of beds)
			expect(Math.hypot(bed.x - fire.x, bed.y - fire.y)).toBeGreaterThan(5);
	});

	it("lets a person of a settlement join the company, who then never comes back as a resident", () => {
		// Five people, all of whom materialise: with a sixth in the record it would step in for the one who left.
		const few = { ...settlement, people: settlement.people.slice(0, 5) };
		const history = regionHistory({
			worldSeed: 11,
			hours: () => 8,
			player: () => pointOf(cell),
			run: false,
		});
		history.settle([few]);
		history.step();
		const before = history.views();
		const first = before[0];
		expect(first).toBeDefined();
		const person = history.recruit(first?.index ?? 0);
		expect(person?.profile.age).toBeGreaterThan(0);
		expect(person?.gear.length).toBeGreaterThan(0);
		history.step();
		expect(history.views().length).toBe(before.length - 1);
		expect(history.snapshot()?.recruited).toHaveLength(1);
		// An index that no resident holds recruits nobody.
		expect(history.recruit(5000)).toBeUndefined();
		// A save carries it: a new session from the delta does not bring the person back.
		const again = regionHistory({
			worldSeed: 11,
			hours: () => 8,
			player: () => pointOf(cell),
			saved: JSON.parse(JSON.stringify(history.snapshot())),
			run: false,
		});
		again.settle([few]);
		again.step();
		expect(again.views().length).toBe(before.length - 1);
	});
});
