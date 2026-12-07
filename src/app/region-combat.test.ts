import { expect, test } from "vitest";
import { combatState } from "./region-combat";

const pack = (stances: Record<number, "attack" | "hold" | "flee">) =>
	({
		stance: (index: number) => stances[index] ?? "attack",
		engaged: () => true,
	}) as Parameters<typeof combatState>[0];

test("shows the stance the chosen members share", () => {
	expect(combatState(pack({}), [0, 1], true)).toEqual({
		engaged: true,
		paused: true,
		stance: "attack",
	});
});

test("shows no stance when the chosen members differ", () => {
	expect(
		combatState(pack({ 1: "flee" }), [0, 1], false).stance,
	).toBeUndefined();
});
