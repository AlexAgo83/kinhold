import { expect, test } from "vitest";
import { fordEncounter } from "../../content/ford-combat";
import { COMBAT_TICK_MICROSECONDS, createCombat } from "../sim/combat";
import type { CombatEvent } from "../sim/combat-types";

test("Ford positioning wins at least 30 percentage points more often than charging", () => {
	const prepared = fordEncounter(true);
	const charge = fordEncounter(false);
	// The same fighters, gear and orders face the same opposing deployment.
	prepared.groups.company.stance = charge.groups.company.stance;
	const wins = [0, 0];
	const damageTypes = new Set<string>();
	const signatures = new Set<string>();
	let unlabelledHits = 0;

	for (let seed = 0; seed < 100; seed++) {
		for (const [index, setup] of [prepared, charge].entries()) {
			const fight = createCombat(setup, seed);
			for (const event of fight.advance(123_000_000)) {
				if (event.type !== "hit") continue;
				if (!event.limb || !event.damage) unlabelledHits++;
				damageTypes.add(event.damage);
				if (event.signature) signatures.add(event.signature);
			}
			if (fight.snapshot().winner === "company")
				wins[index] = (wins[index] ?? 0) + 1;
		}
	}

	const [positioned = 0, frontal = 0] = wins;
	expect(
		positioned - frontal,
		`Positioned: ${positioned}%; frontal: ${frontal}%`,
	).toBeGreaterThanOrEqual(30);
	expect(unlabelledHits).toBe(0);
	expect(damageTypes).toEqual(new Set(["cut", "blunt", "pierce"]));
	expect(signatures).toEqual(new Set(["hack", "crack", "hook", "aim"]));
});

test("replays combat exactly across tick batches and never resolves before the first strike", () => {
	const setup = fordEncounter(true);
	const whole = createCombat(setup, 42);
	const split = createCombat(setup, 42);
	const first = 8 * COMBAT_TICK_MICROSECONDS - 1;
	expect(split.advance(first)).toEqual([]);
	expect(
		split.snapshot().fighters.some(({ phase }) => phase === "windUp"),
	).toBe(true);
	const events: CombatEvent[] = [];
	for (let tick = 8; tick <= 1230; tick++) {
		events.push(...split.advance(tick === 8 ? 1 : COMBAT_TICK_MICROSECONDS));
	}
	expect(events).toEqual(whole.advance(123_000_000));
	expect(split.snapshot()).toEqual(whole.snapshot());
	expect(events.some(({ type }) => type === "down")).toBe(true);
	expect(events.some(({ type }) => type === "resolve")).toBe(true);
});
