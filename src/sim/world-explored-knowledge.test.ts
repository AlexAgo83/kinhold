import { describe, expect, it } from "vitest";
import {
	createKnowledge,
	knowledgeFromSave,
	knowledgeToSave,
	walkTo,
} from "./world-explored-knowledge";
import { exploredCount } from "./world-explored";

describe("what the company knows of the Broad", () => {
	it("walking marks tiles and reports the places newly visited", () => {
		const knowledge = createKnowledge();
		expect(walkTo(knowledge, 1030, 1030).map(({ id }) => id)).toEqual([
			"thistlewake-ford",
		]);
		expect(exploredCount(knowledge.explored)).toBeGreaterThan(0);
		expect(walkTo(knowledge, 1030, 1030)).toEqual([]);
	});

	it("round-trips, and an older save or a damaged one gives the start knowledge", () => {
		const knowledge = createKnowledge();
		walkTo(knowledge, 7158, 3082);
		const restored = knowledgeFromSave(
			JSON.parse(JSON.stringify(knowledgeToSave(knowledge))),
		);
		expect(restored.explored.bits).toEqual(knowledge.explored.bits);
		expect(restored.places).toEqual(knowledge.places);
		for (const saved of [undefined, null, 4, { explored: 3, places: "x" }]) {
			const start = knowledgeFromSave(saved);
			expect(exploredCount(start.explored)).toBe(0);
			expect(start.places).toEqual(createKnowledge().places);
		}
	});
});
