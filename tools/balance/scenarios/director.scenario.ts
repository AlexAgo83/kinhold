import { fordContent } from "../../../content/ford.ts";
import { ferrySites, fordFieldEncounter } from "../../../content/ford-field.ts";
import {
	createFerrySurvivors,
	type FerryEvent,
} from "../../../src/sim/ferry-survivors.ts";
import {
	DAY_TICKS,
	FORD_TICK_MICROSECONDS,
	TICKS_PER_HOUR,
} from "../../../src/sim/ford-simulation.ts";
import type { Scenario } from "../scenario.ts";

const day = DAY_TICKS * FORD_TICK_MICROSECONDS;
const observationDays = 12;
const observationEnd =
	((observationDays + 2) * day + 65_000_000) / FORD_TICK_MICROSECONDS;
const source = "docs/design/event-director.md";
function fordEvents(seed: number, extraDays = 0) {
	const ferry = createFerrySurvivors(
		fordContent,
		fordFieldEncounter(),
		ferrySites,
		seed,
	);
	ferry.combat.queue([2], { kind: "work", point: ferrySites.ferry });
	ferry.advance(2 * day);
	ferry.combat.queue([1, 2, 3], { kind: "move", point: ferrySites.toll });
	ferry.advance(65_000_000);
	ferry.choose("help");
	ferry.advance((observationDays + extraDays) * day);
	return ferry.snapshot().events;
}

function firstRaid(seed: number) {
	const events = fordEvents(seed);
	let warning: Extract<FerryEvent, { kind: "raidWarning" }> | undefined;
	for (const event of events) {
		if (event.kind === "raidWarning") warning = event;
		if (event.kind === "raidWithdrawn") warning = undefined;
		if (event.kind !== "raidAttack") continue;
		const warningHours = warning
			? (event.tick - warning.tick) / TICKS_PER_HOUR
			: null;
		const raidHour = event.tick / TICKS_PER_HOUR;
		const violation =
			event.tick < 3 * DAY_TICKS ||
			warning?.raid.target !== event.raid.target ||
			warning.starts !== event.tick ||
			warningHours === null ||
			warningHours < 12 ||
			warningHours > 24;
		return { violation, raidHour, warningHours, target: event.raid.target };
	}
	return { violation: true, raidHour: null, warningHours: null, target: null };
}

function relief(seed: number) {
	const events = fordEvents(seed, 3).flatMap<{
		kind: string;
		tick: number;
		until: number | null;
	}>((event) => {
		switch (event.kind) {
			case "packAttack":
			case "raidAttack":
				return [{ kind: event.kind, tick: event.tick, until: null }];
			case "relief":
				return [{ kind: event.threat, tick: event.tick, until: event.until }];
			default:
				return [];
		}
	});
	let pending: string | undefined;
	let quietUntil = 0;
	let violations = 0;
	let shortestReliefHours: number | null = null;
	for (const event of events) {
		if (event.until === null) {
			if (pending || event.tick < quietUntil) violations++;
			if (event.tick > observationEnd) break;
			pending = event.kind;
		} else {
			const hours = (event.until - event.tick) / TICKS_PER_HOUR;
			if (pending !== `${event.kind}Attack` || hours < 48) violations++;
			shortestReliefHours = Math.min(shortestReliefHours ?? hours, hours);
			quietUntil = event.until;
			pending = undefined;
		}
	}
	if (pending || shortestReliefHours === null) violations++;
	return { violations, shortestReliefHours, events };
}

const scenarios: Scenario[] = [
	{
		id: "ford-first-raid",
		description:
			"Ferry Survivors opening and help at the toll. The first raid must arrive within the observation window, after 72 elapsed hours and a 12 to 24 hour warning for its target.",
		metric: {
			label: "Seeds with a first-raid pacing violation",
			target: 0,
			comparison: "<=",
			source: `${source} (Role and Determinism and tests)`,
			measure(samples) {
				const hours = samples.flatMap(({ outcome }) =>
					typeof outcome.raidHour === "number" ? [outcome.raidHour] : [],
				);
				return {
					value: samples.filter(({ outcome }) => outcome.violation).length,
					breakdown: hours.length
						? {
								earliestRaidHour: Math.min(...hours),
								latestRaidHour: Math.max(...hours),
							}
						: undefined,
				};
			},
		},
		run(seed) {
			const outcome = firstRaid(seed);
			return {
				score: outcome.violation ? -1 : (outcome.raidHour ?? 0) - 72,
				outcome,
			};
		},
	},
	{
		id: "ford-peak-relief",
		description:
			"Ferry Survivors opening and help at the toll. Every pack or raid peak in the opening and the next 12 days must end in relief and allow at least 48 hours before another major threat. An additional three days observe late settlements and relief.",
		metric: {
			label: "Seeds with a peak relief violation",
			target: 0,
			comparison: "<=",
			source: `${source} (Pacing and Determinism and tests)`,
			measure(samples) {
				const hours = samples.flatMap(({ outcome }) =>
					typeof outcome.shortestReliefHours === "number"
						? [outcome.shortestReliefHours]
						: [],
				);
				return {
					value: samples.filter(({ outcome }) => Number(outcome.violations) > 0)
						.length,
					breakdown: hours.length
						? { shortestReliefHours: Math.min(...hours) }
						: undefined,
				};
			},
		},
		run(seed) {
			const outcome = relief(seed);
			return {
				score: outcome.violations
					? -outcome.violations
					: (outcome.shortestReliefHours ?? 0),
				outcome,
			};
		},
	},
];
export default scenarios;
