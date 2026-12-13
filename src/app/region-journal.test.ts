import { describe, expect, it } from "vitest";
import { regionJournal } from "./region-journal";

const point = { x: 1, y: 2 };

function setup() {
	let clock = { day: 1, hour: 8 };
	const shown: number[] = [];
	const journal = regionJournal(
		() => clock,
		(list) => shown.push(list.length),
		() => {},
		() => {},
	);
	return {
		journal,
		shown,
		at: (day: number, hour: number) => (clock = { day, hour }),
	};
}

describe("region journal", () => {
	it("keeps three lines for the corner and the day, hour, member and alert of each", () => {
		const { journal, at } = setup();
		at(3, 14);
		journal.journal(
			() => "a",
			point,
			() => "Maëlle",
		);
		journal.journal("hudEventPackSeen", point);
		for (let line = 0; line < 3; line++) journal.journal(() => "b", point);
		expect(journal.events).toHaveLength(3);
		expect(journal.history).toHaveLength(5);
		const oldest = journal.history.at(-1);
		expect(oldest).toMatchObject({ day: 3, hour: 14 });
		expect(oldest?.who?.(() => "")).toBe("Maëlle");
		expect(journal.history.find(({ alert }) => alert)).toBeDefined();
	});

	it("remembers 200 lines, newest first", () => {
		const { journal } = setup();
		for (let line = 0; line < 230; line++)
			journal.journal(() => String(line), { x: line, y: 0 });
		expect(journal.history).toHaveLength(200);
		expect(journal.history[0]?.point.x).toBe(229);
	});
});
