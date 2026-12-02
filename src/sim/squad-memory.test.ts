import { expect, test } from "vitest";
import { createSquadMemory } from "./squad-memory.ts";

test("ordinary impressions decay, while a repeated or strong experience becomes lasting", () => {
	const squad = createSquadMemory([
		{ id: 1, resolve: 80 },
		{ id: 2, resolve: 80 },
	]);
	const rally = { kind: "ralliedMe", speaker: 1, other: 2 } as const;

	squad.observe({ ...rally, tick: 0 });
	expect(squad.opinion(1, 2, 0)).toBe(16);
	expect(squad.opinion(1, 2, 80)).toBe(0);
	expect(squad.snapshot(80).chronicle).toEqual([]);

	squad.observe({ ...rally, tick: 100 });
	squad.observe({ ...rally, tick: 105 });
	expect(squad.snapshot(1000).chronicle).toEqual([
		{ kind: "memory", memory: { ...rally, tick: 100 } },
		{ kind: "memory", memory: { ...rally, tick: 105 } },
	]);
	expect(squad.opinion(1, 2, 1000)).toBe(32);
	expect(squad.opinion(2, 1, 1000)).toBe(0);
});
