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
import { createTranslator } from "../ui/catalogs/format-message";
import { ferryView } from "./ferry-view";

const day = DAY_TICKS * FORD_TICK_MICROSECONDS;
const seeds = [1, 7, 19, 42, 63, 117, 204, 915, 1756, 6415];
const start = (seed: number) =>
	createFerrySurvivors(fordContent, fordFieldEncounter(), ferrySites, seed);

test.each([7, 42])(
	"seed %i runs the valley without completing any opening step for an idle player",
	(seed) => {
		const scenario = start(seed);
		scenario.choose("rob");
		scenario.advance(3 * day);
		expect(scenario.snapshot()).toMatchObject({
			completed: [],
			fire: false,
			food: 0,
			reputation: 0,
			day: 4,
		});
		expect(scenario.snapshot().choice).toBeUndefined();
		expect(scenario.snapshot().choiceSite).toBeUndefined();
	},
);

test.each([1, 42, 117])(
	"seed %i accepts real actions out of order and suggests goals after the choice",
	(seed) => {
		const scenario = start(seed);
		const { combat } = scenario;
		const translate = createTranslator(["en"]);
		const queue = (
			ids: number[],
			kind: "move" | "work" | "guard",
			point: { x: number; y: number },
			target?: number,
		) => combat.queue(ids, { kind, point, target });
		const company = [1, 2, 3];
		const patient = combat.snapshot().fighters[0];
		if (!patient) throw new Error("Missing Varn.");

		queue([2], "work", patient, patient.id);
		scenario.advance(3_000_000);
		expect(scenario.snapshot().completed).toEqual(["wound"]);
		expect(combat.snapshot().fighters[0]?.bleeding).toBe(0);
		expect(scenario.snapshot().memories.members[0]?.relations).toMatchObject([
			{ other: 2, opinion: 48 },
		]);

		queue(company, "guard", ferrySites.ferry);
		scenario.advance(FORD_TICK_MICROSECONDS);
		expect(scenario.snapshot().completed).toEqual(["wound", "rule"]);
		queue([2], "work", ferrySites.ferry);
		scenario.advance(5_000_000);
		expect(scenario.snapshot().completed).toEqual(["wound", "rule", "fire"]);

		queue(company, "move", ferrySites.village);
		scenario.advance(55_000_000);
		expect(scenario.snapshot()).toMatchObject({ choiceSite: "village" });
		expect(scenario.snapshot().completed).toEqual([
			"wound",
			"rule",
			"fire",
			"hamlet",
		]);
		queue([2], "work", ferrySites.village);
		scenario.advance(2_000_000);
		expect(scenario.snapshot().completed).toContain("wages");

		const choice = seed % 2 ? "help" : "rob";
		scenario.choose(choice);
		scenario.choose(choice === "help" ? "rob" : "help");
		expect(scenario.snapshot()).toMatchObject({
			choice,
			reputation: choice === "help" ? 1 : -1,
			food: choice === "help" ? 6 : 9,
		});
		for (let elapsed = 0; elapsed <= 3; elapsed++) {
			const view = ferryView(translate, scenario.snapshot(), true);
			expect(view.opening).toEqual([]);
			expect(view.marker).toBeDefined();
			expect(view.goals.length).toBeGreaterThan(0);
			expect(view.goals.every(({ cause }) => cause.length > 0)).toBe(true);
			if (elapsed < 3) scenario.advance(day);
		}
		expect(scenario.snapshot().day).toBe(4);
		expect(
			scenario.snapshot().goals.open.some(({ kind }) => kind === "food"),
		).toBe(true);
		queue([2], "work", ferrySites.village);
		scenario.advance(2_000_000);
		expect(scenario.snapshot().food).toBe(3);

		queue(company, "move", ferrySites.ferry);
		scenario.advance(60_000_000);
		expect(scenario.snapshot().completed).toContain("night");
		queue(company, "move", ferrySites.toll);
		scenario.advance(60_000_000);
		expect(scenario.snapshot().completed).toContain("toll");
	},
);

test.each(seeds)(
	"seed %i warns before wolves can attack and gives each peak relief",
	(seed) => {
		const scenario = start(seed);
		const firstDay = scenario.advance(day);
		expect(firstDay.some(({ type }) => type === "hit" || type === "down")).toBe(
			false,
		);
		expect(
			scenario.snapshot().events.some(({ kind }) => kind === "packWarning"),
		).toBe(true);
		expect(scenario.combat.snapshot().fighters).toHaveLength(3);

		const secondDay = scenario.advance(day);
		expect(secondDay.some(({ type }) => type === "hit")).toBe(true);
		expect(
			scenario.combat
				.snapshot()
				.fighters.every(({ phase }) => phase !== "down"),
		).toBe(true);

		scenario.advance(10 * day);
		const { events } = scenario.snapshot();
		expect(events.some(({ kind }) => kind === "packAttack")).toBe(true);
		expect(events.some(({ kind }) => kind === "raidAttack")).toBe(true);
		let quietUntil = 0;
		let pending: "raid" | "pack" | undefined;
		let raidWarning:
			| Extract<(typeof events)[number], { kind: "raidWarning" }>
			| undefined;
		for (const event of events) {
			if (event.kind === "raidWarning") raidWarning = event;
			if (event.kind === "raidWithdrawn") raidWarning = undefined;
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
					expect(event.tick).toBeGreaterThan(DAY_TICKS);
					expect(
						events.some(
							({ kind, tick }) =>
								kind === "packWarning" && tick + TICKS_PER_HOUR <= event.tick,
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
	for (const scenario of [whole, split])
		scenario.combat.queue([3], { kind: "work", point: ferrySites.ferry });
	const boundary = 73 * FORD_TICK_MICROSECONDS + COMBAT_TICK_MICROSECONDS - 1;
	const first = split.advance(boundary);
	const second = split.advance(6 * day - boundary);
	expect([...first, ...second]).toEqual(whole.advance(6 * day));
	expect(split.snapshot()).toEqual(whole.snapshot());
	expect(split.combat.snapshot()).toEqual(whole.combat.snapshot());
});
