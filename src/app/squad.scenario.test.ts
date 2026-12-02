import { expect, test } from "vitest";
import { fordEncounter } from "../../content/ford-combat";
import { createSquadCombat } from "../sim/combat-squad";

test("a seeded rescue records a story and reciprocal bonds across tick batches", () => {
	const run = (batch: number) => {
		const fight = createSquadCombat(fordEncounter(true), 1);
		for (let elapsed = 0; elapsed < 40_000_000; elapsed += batch) {
			fight.advance(batch);
		}
		expect(fight.snapshot().winner).toBe("company");
		expect(fight.squad().fallen).toEqual([1]);
		fight.order("rescue", 2, 1);
		fight.order("rescue", 3, 1);
		return fight.squad();
	};

	const squad = run(40_000_000);
	expect(run(100_000)).toEqual(squad);
	expect(squad.resolved).toEqual([[1, "rescued"]]);
	expect(squad.chronicle).toMatchObject([
		{
			kind: "memory",
			memory: { kind: "savedMe", speaker: 1, other: 2, fallTick: 58 },
		},
		{
			kind: "memory",
			memory: { kind: "savedAlly", speaker: 2, other: 1, fallTick: 58 },
		},
		{ kind: "return", memory: { speaker: 2, other: 1, fallTick: 58 } },
	]);
	expect(squad.members[0]?.relations).toMatchObject([
		{ other: 2, opinion: 48 },
	]);
	expect(squad.members[1]?.relations).toMatchObject([
		{ other: 1, opinion: 40 },
	]);
});

test("sharing changes a later order into a refusal with a reason", () => {
	const fight = createSquadCombat(fordEncounter(true), 1);
	fight.order("share", 1, 2);
	fight.advance(40_000_000);
	fight.order("leave", 2, 1);

	const squad = fight.squad();
	expect(squad.resolved).toEqual([]);
	expect(squad.chronicle.at(-1)).toMatchObject({
		kind: "refusal",
		speaker: 2,
		other: 1,
		reason: "bond",
	});
	fight.order("rescue", 2, 1);
	expect(fight.squad().resolved).toEqual([[1, "rescued"]]);
});

test("desertion removes a member from orders only after two different recorded warnings", () => {
	const fight = createSquadCombat(fordEncounter(true), 1);
	fight.order("take", 1, 3);
	fight.order("take", 1, 3);
	expect(fight.squad().members[2]).toMatchObject({
		deserted: false,
		warnings: [{ kind: "tookShare", other: 1 }],
		relations: [{ other: 1, opinion: -36 }],
	});
	fight.advance(40_000_000);
	fight.order("rescue", 3, 1);
	expect(fight.squad().chronicle.at(-1)).toMatchObject({
		kind: "refusal",
		reason: "fear",
	});
	fight.order("leave", 3, 1);
	expect(fight.squad().chronicle.at(-1)).toMatchObject({
		kind: "refusal",
		reason: "distrust",
	});
	fight.order("leave", 2, 1);
	const squad = fight.squad();
	expect(squad.members[2]).toMatchObject({
		deserted: true,
		warnings: [{ kind: "tookShare" }, { kind: "leftAlly", leftBehind: 1 }],
	});
	expect(
		squad.chronicle.filter(
			(entry) =>
				"memory" in entry &&
				entry.memory.speaker === 3 &&
				entry.kind !== "memory",
		),
	).toMatchObject([
		{ kind: "warning", count: 1 },
		{ kind: "warning", count: 2 },
		{ kind: "desertion" },
	]);
	expect(squad.options.map(({ id }) => id)).not.toContain(3);
	expect(
		squad.options.flatMap(({ companions }) => companions.map(({ id }) => id)),
	).not.toContain(3);
	expect(squad.chronicle.some(({ kind }) => kind === "betrayal")).toBe(true);
});
