import { COMBAT_TICK_MICROSECONDS, createCombat } from "./combat.ts";
import { createFighter } from "./combat-fighter.ts";
import { active } from "./combat-movement.ts";
import type {
	CombatEvent,
	CombatPoint,
	CombatSetup,
	FighterSetup,
} from "./combat-types.ts";
import { createFixedTimestep } from "./fixed-timestep.ts";
import {
	createFordDirector,
	type DirectorEvent,
	type Threat,
} from "./ford-director.ts";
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

type Sites = Record<"ferry" | "village" | "toll", CombatPoint>;
export type TollChoice = "help" | "rob";
type Stage =
	| "fire"
	| "wound"
	| "night"
	| "rule"
	| "hamlet"
	| "wages"
	| "toll"
	| "choice"
	| "settled";
type Opening =
	| "arrival"
	| "fire"
	| "wound"
	| "dawn"
	| "rule"
	| "hamlet"
	| "wages"
	| "elderWarning"
	| "toll";
export type FerryEvent =
	| DirectorEvent
	| { kind: Opening; tick: number }
	| { kind: TollChoice; tick: number; food: number }
	| { kind: "rations"; tick: number; eaten: number; needed: number }
	| {
			kind: "raidLoot" | "raidDefended";
			tick: number;
			food: number;
			target: RaidSite;
	  };

const nearby = (a: CombatPoint, b: CombatPoint, radius: number) =>
	Math.hypot(a.x - b.x, a.y - b.y) <= radius;

export function createFerrySurvivors(
	content: FordContent,
	setup: CombatSetup,
	sites: Sites,
	seed: number,
) {
	const roster = setup.fighters;
	const [patient, helper] = roster;
	if (!patient || !helper)
		throw new Error("The ferry needs a patient and a helper.");
	const helperId = helper.id;
	const wound = createFighter(patient);
	wound.wounds.offArm = 22;
	wound.bleeding = 3;
	const combat = createCombat(
		setup,
		seed ^ 0x11a3cbe4,
		new Map([[patient.id, wound]]),
	);
	const memory = createSquadMemory(roster);
	const log: FerryEvent[] = [{ kind: "arrival", tick: 0 }];
	const director = createFordDirector(seed, (event) => log.push(event));
	let stage: Stage = "fire";
	let fire = false;
	let food = roster.length * 2;
	let reputation = 0;
	let choice: TollChoice | undefined;
	let valleyTick = 0;
	let threat: Threat | undefined;
	let fighting = false;
	let raidDefended = false;
	let nightPassed = false;
	let fightEvents: CombatEvent[] = [];
	const valley = createFordSimulation(content, createSeededRandom(seed), {
		get awaitingRaid() {
			return director.awaitingRaid;
		},
		wolfTrail() {
			if (stage !== "night" || nightPassed) return;
			const track = company().find(({ id }) => id === patient.id);
			if (track?.wounds.offArm) return cellAt(sites.ferry);
		},
		raid: director.raid,
		raidCanLoot: () => (fighting ? undefined : !raidDefended),
	});
	const cell = valley.world.cellMeters;
	const step = createFixedTimestep(COMBAT_TICK_MICROSECONDS, advanceTick);

	function cellAt(point: CombatPoint) {
		return { x: Math.round(point.x / cell), y: Math.round(point.y / cell) };
	}

	function metres(point: CombatPoint) {
		return { x: Math.round(point.x * cell), y: Math.round(point.y * cell) };
	}

	function company() {
		return combat.snapshot().fighters.filter(({ side }) => side === "company");
	}

	function at(site: keyof Sites) {
		return company().some(
			(fighter) => active(fighter) && nearby(fighter, sites[site], 7),
		);
	}

	function record(kind: Opening) {
		log.push({ kind, tick: valleyTick });
	}

	function march(site: keyof Sites) {
		combat.queue(
			roster.map(({ id }) => id),
			{ kind: "move", point: sites[site] },
		);
	}

	function startThreat(kind: Threat, point: CombatPoint, count: number) {
		threat = kind;
		fighting = true;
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

	function advanceTick(tick: number) {
		for (const event of combat.advance(COMBAT_TICK_MICROSECONDS))
			fightEvents.push(event);
		if (stage === "wound") checkBandage();
		if (stage === "fire" || stage === "wound") return;
		if (tick % (FORD_TICK_MICROSECONDS / COMBAT_TICK_MICROSECONDS) !== 0)
			return;
		valleyTick++;
		const winner = fighting ? combat.snapshot().winner : undefined;
		if (winner) {
			fighting = false;
			combat.encounter([]);
			if (threat === "pack") {
				nightPassed = true;
				settleThreat();
			} else {
				raidDefended = winner === "company";
			}
		}
		for (const event of valley.advance(FORD_TICK_MICROSECONDS)) {
			if (event.type === "raidDecided") {
				threat = "raid";
				raidDefended = false;
				const target = metres(content[event.target].position);
				if (
					company().some(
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
		if (stage === "night" && !nightPassed && !threat) {
			const pack = at("ferry") ? valley.packNear(cellAt(sites.ferry)) : [];
			const wolf = pack[0];
			if (director.pack(valleyTick, pack.length) && wolf)
				startThreat("pack", metres(wolf.position), pack.length);
		}
		if (
			stage === "night" &&
			nightPassed &&
			valleyTick % DAY_TICKS >= 6 * TICKS_PER_HOUR
		) {
			stage = "rule";
			record("dawn");
		}
		if (stage === "hamlet" && at("village")) {
			stage = "wages";
			record("hamlet");
		}
		if (stage === "choice" && !at("toll")) stage = "toll";
		if (stage === "toll" && at("toll")) {
			stage = "choice";
			record("toll");
		}
		if (valleyTick % DAY_TICKS === 0) {
			const needed = roster.length;
			const eaten = Math.min(needed, food);
			food -= eaten;
			log.push({ kind: "rations", tick: valleyTick, needed, eaten });
		}
	}

	function settleThreat() {
		director.settle(valleyTick);
		threat = undefined;
	}

	function checkBandage() {
		const target = company().find(({ id }) => id === wound.id);
		if (target && !target.bleeding) {
			stage = "night";
			record("wound");
		}
		return target;
	}

	return {
		combat,
		get openingAid() {
			return stage === "fire" || stage === "wound";
		},
		advance(elapsed: number) {
			fightEvents = [];
			step(elapsed);
			return fightEvents;
		},
		objective() {
			switch (stage) {
				case "fire":
					if (!at("ferry")) return march("ferry");
					fire = true;
					stage = "wound";
					return record("fire");
				case "wound": {
					combat.aid("bandage", helperId, patient.id);
					const target = checkBandage();
					if (target?.bleeding)
						combat.queue([helperId], {
							kind: "work",
							point: target,
							target: target.id,
						});
					return;
				}
				case "night":
					if (!threat) march("ferry");
					return;
				case "rule":
					combat.setStance("company", "guard");
					stage = "hamlet";
					record("rule");
					return march("village");
				case "hamlet":
					return march("village");
				case "wages":
					stage = "toll";
					record("wages");
					memory.observe({
						kind: "dressedWreckWound",
						speaker: wound.id,
						other: helperId,
						tick: valleyTick,
					});
					record("elderWarning");
					return march("toll");
				case "toll":
					return march("toll");
			}
		},
		choose(value: TollChoice) {
			if (stage !== "choice" || !at("toll")) return;
			choice = value;
			stage = "settled";
			const moved = valley.tollSupplies(value === "help");
			if (value === "rob") food += moved;
			reputation += value === "help" ? 1 : -1;
			log.push({ kind: value, tick: valleyTick, food: moved });
		},
		snapshot() {
			return {
				stage,
				fire,
				food,
				reputation,
				choice,
				threat,
				day: Math.floor(valleyTick / DAY_TICKS) + 1,
				hour: Math.floor(valleyTick / TICKS_PER_HOUR) % 24,
				events: log.slice(),
				memories: memory.snapshot(valleyTick),
			};
		},
	};
}

export type FerrySnapshot = ReturnType<
	ReturnType<typeof createFerrySurvivors>["snapshot"]
>;
