import { COMBAT_TICK_MICROSECONDS, createCombat } from "./combat.ts";
import { fieldAidOptions } from "./combat-aid.ts";
import { createFighter } from "./combat-fighter.ts";
import { active } from "./combat-movement.ts";
import type {
	CombatEvent,
	CombatPoint,
	CombatSetup,
	Fighter,
	FighterSetup,
} from "./combat-types.ts";
import {
	type FerryGoal,
	type FerrySite,
	type OpeningStep,
	openingSteps,
} from "./ferry-goals.ts";
import { createFixedTimestep } from "./fixed-timestep.ts";
import {
	createFordDirector,
	type DirectorEvent,
	type Threat,
} from "./ford-director.ts";
import { FIRST_TIME_PROTECTION_DAYS } from "./ford-failure.ts";
import {
	createFordSimulation,
	DAY_TICKS,
	FORD_TICK_MICROSECONDS,
	type RaidSite,
	TICKS_PER_HOUR,
} from "./ford-simulation.ts";
import type { FordContent } from "./ford-world.ts";
import { createSeededRandom } from "./seeded-random.ts";
import { createSquadMemory } from "./squad-memory.ts";

type Sites = Record<FerrySite, CombatPoint>;
export type TollChoice = "help" | "rob";
type Opening = "arrival" | Exclude<OpeningStep, "choice" | "wound">;
export type FerryEvent =
	| DirectorEvent
	| { kind: "wound"; tick: number; actor: number }
	| { kind: Opening | "camp" | "ruin" | "recovery"; tick: number }
	| { kind: TollChoice | "forage"; tick: number; food: number }
	| { kind: "rations"; tick: number; eaten: number; needed: number }
	| {
			kind: "raidLoot" | "raidDefended";
			tick: number;
			food: number;
			target: RaidSite;
	  };

const nearby = (a: CombatPoint, b: CombatPoint, radius: number) =>
	Math.hypot(a.x - b.x, a.y - b.y) <= radius;
const siteRadius = 7;

export function createFerrySurvivors(
	content: FordContent,
	setup: CombatSetup,
	sites: Sites,
	seed: number,
) {
	const roster = setup.fighters;
	const [patient] = roster;
	if (!patient) throw new Error("The ferry needs a patient.");
	const patientId = patient.id;
	const wound = createFighter(patient);
	wound.wounds.offArm = 22;
	wound.bleeding = 3;
	const memory = createSquadMemory(roster);
	const log: FerryEvent[] = [{ kind: "arrival", tick: 0 }];
	const director = createFordDirector(seed, (event) => log.push(event));
	const completed = new Set<OpeningStep>();
	const explored = new Set<FerrySite>();
	const abandoned = new Set<number>();
	let leftCamp = false;
	let food = roster.length * 2;
	let reputation = 0;
	let choice: TollChoice | undefined;
	let valleyTick = 0;
	let threat: Threat | undefined;
	let raidTarget: RaidSite | undefined;
	let fighting = false;
	let raidDefended = false;
	let lastRations = 0;
	let fightEvents: CombatEvent[] = [];
	const combat = createCombat(
		setup,
		seed ^ 0x11a3cbe4,
		// The first survivor starts wounded only when someone is there to dress the wound.
		new Map(roster.length > 1 ? [[patient.id, wound]] : []),
		{
			aid(kind, actor, target) {
				if (
					kind !== "bandage" ||
					target.id !== patientId ||
					completed.has("wound")
				)
					return;
				completed.add("wound");
				log.push({ kind: "wound", actor: actor.id, tick: valleyTick });
				if (actor.id !== target.id)
					memory.observe({
						kind: "dressedWreckWound",
						speaker: target.id,
						other: actor.id,
						tick: valleyTick,
					});
			},
			guard: () => finish("rule"),
			move: checkTravel,
			work(_actor, point) {
				if (nearby(point, sites.ferry, siteRadius)) finish("fire");
				if (!nearby(point, sites.village, siteRadius)) return;
				finish("wages");
				if (food >= roster.length || lastRations === day()) return;
				const given = valley.hamletRations(roster.length);
				if (!given) return;
				food += given;
				lastRations = day();
				log.push({ kind: "forage", tick: valleyTick, food: given });
			},
		},
	);
	const valley = createFordSimulation(content, createSeededRandom(seed), {
		get awaitingRaid() {
			return director.awaitingRaid;
		},
		wolfTrail() {
			// A bandaged arm leaves no blood trail. The pack may still investigate
			// the occupied wreck on its nightly hunt.
			if (at("ferry")) return cellAt(sites.ferry);
		},
		raid: director.raid,
		raidCanLoot: () => (fighting ? undefined : !raidDefended),
	});
	const cell = valley.world.cellMeters;
	const step = createFixedTimestep(COMBAT_TICK_MICROSECONDS, advanceTick);

	function day() {
		return Math.floor(valleyTick / DAY_TICKS) + 1;
	}

	function cellAt(point: CombatPoint) {
		return { x: Math.round(point.x / cell), y: Math.round(point.y / cell) };
	}

	function metres(point: CombatPoint) {
		return { x: Math.round(point.x * cell), y: Math.round(point.y * cell) };
	}

	function company() {
		return combat.snapshot().fighters.filter(({ side }) => side === "company");
	}

	function at(site: FerrySite, members: readonly Fighter[] = company()) {
		return members.some(
			(fighter) => active(fighter) && nearby(fighter, sites[site], siteRadius),
		);
	}

	function finish(kind: Exclude<OpeningStep, "choice" | "wound">) {
		if (completed.has(kind)) return;
		completed.add(kind);
		log.push({ kind, tick: valleyTick });
	}

	function checkTravel(
		actor: Fighter,
		fighters: readonly Fighter[],
		from: CombatPoint,
	) {
		if (fighting) {
			for (const ally of fighters) {
				if (
					ally.side !== "company" ||
					ally.phase !== "down" ||
					abandoned.has(ally.id) ||
					!nearby(from, ally, 12) ||
					nearby(actor, ally, 12)
				)
					continue;
				abandoned.add(ally.id);
				memory.observe({
					kind: "abandonedMe",
					speaker: ally.id,
					other: actor.id,
					tick: valleyTick,
				});
			}
		}
		if (completed.has("fire")) {
			if (
				!at(
					"ferry",
					fighters.filter(({ side }) => side === "company"),
				)
			)
				leftCamp = true;
			else if (leftCamp && nearby(actor, sites.ferry, siteRadius))
				finish("night");
		}
		if (nearby(actor, sites.village, siteRadius)) finish("hamlet");
		if (nearby(actor, sites.toll, siteRadius)) finish("toll");
		for (const site of ["camp", "ruin"] as const) {
			if (explored.has(site) || !nearby(actor, sites[site], siteRadius))
				continue;
			explored.add(site);
			log.push({ kind: site, tick: valleyTick });
		}
	}

	function startThreat(kind: Threat, point: CombatPoint, count: number) {
		threat = kind;
		fighting = true;
		abandoned.clear();
		const wolves = kind === "pack";
		const opponents = Array.from(
			{ length: count },
			(_, index): FighterSetup => {
				const y = point.y + index;
				const x =
					setup.canWalk?.({ x: point.x, y }) === false ? point.x - 6 : point.x;
				return {
					id: 20 + index,
					side: "raiders",
					kind: wolves ? "wolf" : undefined,
					weapon: wolves || index % 2 === 0 ? "cudgel" : "spear",
					x,
					y,
					skill: wolves ? 21 : 26,
					resolve: wolves ? 70 : 80,
					leader: index === 0,
				};
			},
		);
		combat.encounter(opponents);
	}

	function settleThreat() {
		director.settle(valleyTick);
		threat = undefined;
		raidTarget = undefined;
	}

	function advanceTick(tick: number) {
		fightEvents.push(...combat.advance(COMBAT_TICK_MICROSECONDS));
		if (tick % (FORD_TICK_MICROSECONDS / COMBAT_TICK_MICROSECONDS) !== 0)
			return;
		valleyTick++;
		const state = combat.snapshot();
		const members = state.fighters.filter(({ side }) => side === "company");
		if (fighting && state.winner) {
			fighting = false;
			const protectedStart = day() <= FIRST_TIME_PROTECTION_DAYS;
			if (protectedStart && !members.some(active))
				log.push({ kind: "recovery", tick: valleyTick });
			combat.encounter([], protectedStart);
			if (threat === "pack") settleThreat();
			else raidDefended = state.winner === "company";
		}
		for (const event of valley.advance(FORD_TICK_MICROSECONDS)) {
			if (event.type === "raidDecided") {
				threat = "raid";
				raidTarget = event.target;
				raidDefended = false;
				const target = metres(content[event.target].position);
				if (
					members.some(
						(fighter) => active(fighter) && nearby(fighter, target, 45),
					)
				)
					startThreat("raid", metres(content.overlook), content.raiderCount);
			}
			if (event.type === "lootReturned") {
				log.push({
					kind: raidDefended ? "raidDefended" : "raidLoot",
					tick: event.tick,
					food: event.food,
					target: event.target,
				});
				settleThreat();
			}
		}
		if (director.seekingPack && !threat) {
			const pack = at("ferry", members)
				? valley.packNear(cellAt(sites.ferry))
				: [];
			const wolf = pack[0];
			const count = Math.min(2, pack.length);
			if (director.pack(valleyTick, count) && wolf)
				startThreat("pack", metres(wolf.position), count);
		}
		if (valleyTick % DAY_TICKS === 0) {
			const needed = roster.length;
			const eaten = Math.min(needed, food);
			food -= eaten;
			log.push({ kind: "rations", tick: valleyTick, needed, eaten });
		}
	}

	function goals(
		members: ReturnType<typeof company>,
		choiceSite?: "village" | "toll",
	) {
		const patientPoint =
			members.find(({ id }) => id === patientId) ?? sites.ferry;
		const injured = members.find(
			(member) => active(member) && fieldAidOptions(member).length,
		);
		const opening: Record<OpeningStep, CombatPoint> = {
			fire: sites.ferry,
			wound: patientPoint,
			night: sites.ferry,
			rule: members.find(active) ?? sites.ferry,
			hamlet: sites.village,
			wages: sites.village,
			toll: sites.toll,
			choice: sites[choiceSite ?? "toll"],
		};
		const pending = openingSteps
			.filter((kind) => !completed.has(kind))
			.map((kind) => ({ kind, point: opening[kind] }));
		const open: FerryGoal[] = [];
		const raid = raidTarget ?? director.raidWarning?.candidate.target;
		if (raid)
			open.push({
				kind: "raid",
				point: sites[raid === "village" ? raid : "toll"],
			});
		if (threat === "pack" || director.packWarned)
			open.push({ kind: "pack", point: sites.ferry });
		if (food <= roster.length)
			open.push({ kind: "food", point: sites.village });
		if (
			injured &&
			(injured.id !== patientId || completed.has("wound") || choice)
		)
			open.push({ kind: "care", point: injured });
		const sitesToWatch = [
			{ kind: "watchToll", site: "toll" },
			{ kind: "scoutCamp", site: "camp" },
			{ kind: "exploreRuin", site: "ruin" },
		] as const;
		const unvisited = sitesToWatch.filter(({ site }) =>
			site === "toll" ? !completed.has("toll") : !explored.has(site),
		);
		for (const { kind, site } of unvisited.length ? unvisited : sitesToWatch)
			open.push({ kind, point: sites[site] });
		return { pending, open };
	}

	return {
		combat,
		guard() {
			combat.setStance("company", "guard");
			finish("rule");
		},
		advance(elapsed: number) {
			fightEvents = [];
			step(elapsed);
			return fightEvents;
		},
		choose(value: TollChoice) {
			if (choice || (!at("toll") && !at("village"))) return;
			choice = value;
			completed.add("choice");
			const moved = valley.tollSupplies(value === "help");
			if (value === "rob") food += moved;
			reputation += value === "help" ? 1 : -1;
			log.push({ kind: value, tick: valleyTick, food: moved });
			return true;
		},
		snapshot() {
			const members = company();
			const choiceSite = choice
				? undefined
				: at("toll", members)
					? "toll"
					: at("village", members)
						? "village"
						: undefined;
			return {
				completed: [...completed],
				goals: goals(members, choiceSite),
				fire: completed.has("fire"),
				food,
				reputation,
				choice,
				choiceSite,
				threat,
				day: day(),
				hour: Math.floor(valleyTick / TICKS_PER_HOUR) % 24,
				/** The fractional hour of day, so the light follows the minute. */
				time: (valleyTick / TICKS_PER_HOUR) % 24,
				events: log.slice(),
				memories: memory.snapshot(valleyTick),
			};
		},
		sceneAgents() {
			return valley.snapshot().agents;
		},
	};
}

export type FerrySnapshot = ReturnType<
	ReturnType<typeof createFerrySurvivors>["snapshot"]
>;
