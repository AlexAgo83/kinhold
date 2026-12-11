import { expect, test, vi } from "vitest";
import { exploredCount } from "../sim/world-explored";
import {
	createKnowledge,
	knowledgeToSave,
	walkTo,
} from "../sim/world-explored-knowledge";
import { regionExploring } from "./region-exploring";

const entryText = (
	call: unknown,
	format: (key: string, parameters?: unknown) => string,
) => (call as (msg: typeof format) => string)(format);

test("a standing member marks the tiles and a place reached writes one journal line, once", () => {
	const journal = vi.fn();
	const at = { x: 7158, y: 3082 };
	const exploring = regionExploring({
		saved: undefined,
		walkers: () => [at],
		journal,
	});
	exploring.frame();
	exploring.frame();
	expect(exploredCount(exploring.knowledge.explored)).toBeGreaterThan(0);
	expect(journal).toHaveBeenCalledTimes(1);
	const [message, point] = journal.mock.calls[0] ?? [];
	expect(point).toEqual(at);
	expect(
		entryText(message, (key, parameters) =>
			parameters ? `${key}:${JSON.stringify(parameters)}` : key,
		),
	).toBe('hudEventPlaceVisited:{"place":"worldPlaceFurrowMarket"}');
});

test("nobody walking marks nothing, so a resident or a fallen member explores nothing", () => {
	const exploring = regionExploring({
		saved: undefined,
		walkers: () => [],
		journal: vi.fn(),
	});
	exploring.frame();
	expect(exploredCount(exploring.knowledge.explored)).toBe(0);
});

test("a load puts back what was walked and visited places stay quiet", () => {
	const before = createKnowledge();
	walkTo(before, 7158, 3082);
	const journal = vi.fn();
	const exploring = regionExploring({
		saved: JSON.parse(JSON.stringify(knowledgeToSave(before))),
		walkers: () => [{ x: 7158, y: 3082 }],
		journal,
	});
	exploring.frame();
	expect(journal).not.toHaveBeenCalled();
	expect(exploring.snapshot()).toEqual(knowledgeToSave(before));
});
