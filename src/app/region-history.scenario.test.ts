import { expect, it } from "vitest";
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
