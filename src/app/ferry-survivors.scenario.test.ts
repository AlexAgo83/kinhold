import { expect, test } from "vitest";
import { fordContent } from "../../content/ford.ts";
import { ferrySites, fordFieldEncounter } from "../../content/ford-field.ts";
import { COMBAT_TICK_MICROSECONDS } from "../sim/combat.ts";
import { createFerrySurvivors } from "../sim/ferry-survivors.ts";
import {
	DAY_TICKS,
	FORD_TICK_MICROSECONDS,
	TICKS_PER_HOUR,
} from "../sim/ford-simulation.ts";

const day = DAY_TICKS * FORD_TICK_MICROSECONDS;
const seeds = [1, 7, 19, 42, 63, 117, 204, 915, 1756, 6415];
const start = (seed: number) =>
	createFerrySurvivors(fordContent, fordFieldEncounter(), ferrySites, seed);

test.each(seeds)(
	"seed %i reaches the toll and a threat with valid pacing",
	(seed) => {
		const scenario = start(seed);
		expect(scenario.combat.snapshot().fighters).toHaveLength(3);
		expect(scenario.snapshot()).toMatchObject({
			stage: "fire",
			food: 6,
			reputation: 0,
		});
		scenario.objective();
		expect(scenario.snapshot().fire).toBe(true);
		scenario.objective();
		expect(scenario.combat.snapshot().fighters[0]?.bleeding).toBe(0);
		const night = scenario.advance(day / 4);
		expect(
			night.some(
				(event) =>
					event.type === "hit" && (event.actor >= 20 || event.target >= 20),
			),
		).toBe(true);
		expect(scenario.combat.snapshot().fighters).toHaveLength(3);
		expect(scenario.snapshot()).toMatchObject({ stage: "rule" });
		scenario.objective();
		expect(scenario.combat.snapshot().groups.company.stance).toBe("guard");
		scenario.advance(60_000_000);
		expect(scenario.snapshot().stage).toBe("wages");
		scenario.objective();
		expect(scenario.snapshot().memories.members[0]?.relations).toMatchObject([
			{ other: 2, opinion: 48 },
		]);
		scenario.advance(65_000_000);
		expect(scenario.snapshot().stage).toBe("choice");
		const choice = seed % 2 ? "help" : "rob";
		scenario.choose(choice);
		scenario.choose(choice === "help" ? "rob" : "help");
		expect(scenario.snapshot()).toMatchObject({
			choice,
			reputation: choice === "help" ? 1 : -1,
			food: choice === "help" ? 6 : 9,
		});

		scenario.advance(12 * day);
		const { events } = scenario.snapshot();
		expect(events.some(({ kind }) => kind === "packAttack")).toBe(true);
		expect(events.some(({ kind }) => kind === "raidAttack")).toBe(true);
		let quietUntil = 0;
		let pending: "raid" | "pack" | undefined;
		let raidWarning = events.find((event) => event.kind === "raidWarning");
		for (const event of events) {
			if (event.kind === "raidWarning") raidWarning = event;
			if (event.kind === "raidAttack" || event.kind === "packAttack") {
				expect(pending).toBeUndefined();
				expect(event.tick).toBeGreaterThanOrEqual(quietUntil);
				pending = event.kind === "raidAttack" ? "raid" : "pack";
				if (event.kind === "raidAttack") {
					expect(event.tick).toBeGreaterThanOrEqual(3 * DAY_TICKS);
					expect(raidWarning?.raid.target).toBe(event.raid.target);
					expect(raidWarning?.starts).toBe(event.tick);
					const lead = event.tick - (raidWarning?.tick ?? event.tick);
					expect(lead).toBeGreaterThanOrEqual(12 * TICKS_PER_HOUR);
					expect(lead).toBeLessThanOrEqual(24 * TICKS_PER_HOUR);
					raidWarning = undefined;
				} else {
					expect(event.tick).toBeLessThan(6 * TICKS_PER_HOUR);
					expect(
						events.some(
							({ kind, tick }) => kind === "packWarning" && tick < event.tick,
						),
					).toBe(true);
				}
			}
			if (event.kind === "relief") {
				expect(event.threat).toBe(pending);
				expect(event.until - event.tick).toBeGreaterThanOrEqual(2 * DAY_TICKS);
				quietUntil = event.until;
				pending = undefined;
			}
		}
		expect(pending).toBeUndefined();
	},
);

test("replays combat and director events across fractional batches", () => {
	const whole = start(42);
	const split = start(42);
	for (const scenario of [whole, split]) {
		scenario.objective();
		scenario.objective();
	}
	const boundary = 73 * FORD_TICK_MICROSECONDS + COMBAT_TICK_MICROSECONDS - 1;
	const first = split.advance(boundary);
	const second = split.advance(6 * day - boundary);
	expect([...first, ...second]).toEqual(whole.advance(6 * day));
	expect(split.snapshot()).toEqual(whole.snapshot());
	expect(split.combat.snapshot()).toEqual(whole.combat.snapshot());
});
