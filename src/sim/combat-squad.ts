import { createCombat } from "./combat.ts";
import { canGiveAid, fieldAidOptions } from "./combat-aid.ts";
import { active } from "./combat-movement.ts";
import type { CombatEvent, CombatSetup } from "./combat-types.ts";
import {
	campEncounter,
	createFordFailure,
	type FailureOrder,
	type FailureSettings,
	FIRST_TIME_PROTECTION_DAYS,
} from "./ford-failure.ts";
import { createSeededUint32 } from "./seeded-random.ts";
import { createSquadMemory, type Memory } from "./squad-memory.ts";

export type SquadOrder = "rescue" | "leave" | "share" | "take" | FailureOrder;

export function createSquadCombat(
	setup: CombatSetup,
	seed: number,
	settings: FailureSettings = {
		deathProtectedDays: FIRST_TIME_PROTECTION_DAYS,
	},
) {
	let combat = createCombat(setup, seed);
	let tickOffset = 0;
	let settled = false;
	let raid: { actor: number; target: number } | undefined;
	let guard: number | undefined;
	let atRaiderCamp = false;
	const nextRaidSeed = createSeededUint32(seed);
	const failure = createFordFailure(settings);
	const tick = () => tickOffset + combat.tick;
	const roster = setup.fighters.filter(({ side }) => side === "company");
	const memory = createSquadMemory(roster);
	const leader = roster.find(({ leader }) => leader)?.id;
	const fallen = new Map<number, number>();
	const resolved = new Map<number, "rescued" | "left">();
	const unavailable = new Set<number>();
	const shares = new Set(roster.map(({ id }) => id));

	function observe(events: readonly CombatEvent[]) {
		for (const event of events) {
			if (!memory.member(event.target)) continue;
			if (event.type === "down") {
				fallen.set(event.target, event.tick);
				resolved.delete(event.target);
				unavailable.add(event.target);
				for (const { id } of roster) {
					if (unavailable.has(id)) continue;
					memory.observe({
						kind: "sawAllyFall",
						speaker: id,
						other: event.target,
						tick: event.tick,
					});
				}
			}
			if (event.type === "resolve") {
				if (event.morale === "yield") {
					fallen.set(event.target, event.tick);
					resolved.delete(event.target);
				}
				if (event.morale === "rout" || event.morale === "yield")
					unavailable.add(event.target);
				if (
					event.cause === "leaderNearby" &&
					leader !== undefined &&
					leader !== event.target
				)
					memory.observe({
						kind: "ralliedMe",
						speaker: event.target,
						other: leader,
						tick: event.tick,
					});
			}
		}
		return events;
	}

	function settle() {
		const scene = combat.snapshot();
		if (!scene.winner || settled) return;
		settled = true;
		failure.collect(scene);
		for (const [id, state] of failure.casualties) {
			if ((state === "captured" || state === "down") && !fallen.has(id))
				fallen.set(id, tick());
		}
		if (!atRaiderCamp) {
			guard = scene.fighters.find(
				(fighter) => fighter.side === "raiders" && active(fighter),
			)?.id;
		}
		if (raid && scene.winner === "company") {
			recordDecision("rescue", raid.actor, raid.target);
			for (const [id, state] of failure.casualties) {
				if (state === "captured" && !resolved.has(id))
					recordDecision("rescue", raid.actor, id);
			}
			guard = undefined;
		}
		raid = undefined;
	}

	function options() {
		const scene = combat.snapshot();
		const ready = scene.tick === 0 && !atRaiderCamp;
		const available = scene.winner
			? [...failure.members.values()].filter(({ id }) => failure.canFight(id))
			: scene.fighters.filter(
					(fighter) => fighter.side === "company" && active(fighter),
				);
		const party = available.filter(({ id }) => !memory.member(id)?.deserted);
		const injured = scene.winner
			? [...fallen.keys()].filter((id) => {
					const state = failure.casualties.get(id);
					return (
						!resolved.has(id) && (state === "down" || state === "captured")
					);
				})
			: [];
		const patients = scene.winner
			? [...failure.members.values()]
			: scene.fighters;
		const helpers =
			party.length || !scene.winner
				? party
				: patients.filter(
						(patient) =>
							failure.atCamp(patient.id) &&
							!memory.member(patient.id)?.deserted,
					);
		return helpers.map((helper) => ({
			canFight: party.includes(helper),
			id: helper.id,
			resolve: helper.resolve,
			injured: party.includes(helper) ? injured : [],
			share: shares.has(helper.id),
			companions:
				ready || scene.winner
					? party
							.filter(({ id }) => id !== helper.id)
							.map(({ id }) => ({ id, share: shares.has(id) }))
					: [],
			care: patients.flatMap((patient) => {
				const orders = scene.winner
					? failure.orders(patient.id)
					: canGiveAid(helper, patient)
						? fieldAidOptions(patient)
						: [];
				return orders.length ? [{ id: patient.id, orders }] : [];
			}),
		}));
	}

	function order(kind: SquadOrder, actor: number, target: number) {
		const choice = options().find(({ id }) => id === actor);
		const member = memory.member(actor);
		if (!choice || !member) return;
		const now = tick();
		if (
			kind === "bandage" ||
			kind === "splint" ||
			kind === "treat" ||
			kind === "fitHook"
		) {
			if (
				!choice.care.some(
					({ id, orders }) => id === target && orders.includes(kind),
				)
			)
				return;
			if (settled) failure.care(kind, target);
			else if (kind === "bandage" || kind === "splint")
				combat.aid(kind, actor, target);
			return;
		}
		const companion = choice.companions.find(({ id }) => id === target);
		if (kind === "share" && companion && choice.share) {
			shares.delete(actor);
			memory.observe({
				kind: "sharedRations",
				speaker: target,
				other: actor,
				tick: now,
			});
		}
		if (kind === "take" && companion?.share) {
			shares.delete(target);
			const cause: Memory = {
				kind: "tookShare",
				speaker: target,
				other: actor,
				tick: now,
			};
			memory.observe(cause);
			memory.warn(cause);
		}
		if (kind !== "rescue" && kind !== "leave") return;
		if (!choice.injured.includes(target)) return;
		const opinion = memory.opinion(actor, target, now);
		const captured = failure.casualties.get(target) === "captured";
		// The company regroups before a camp raid, outside the battle's morale shock.
		const courage = captured
			? member.courage
			: Math.min(member.courage, choice.resolve);
		const trust = leader === undefined ? 0 : memory.opinion(actor, leader, now);
		const reason =
			kind === "leave" && member.protectiveness + opinion >= 80
				? "bond"
				: kind === "rescue" && courage + member.protectiveness + opinion < 85
					? "fear"
					: member.obedience + member.loyalty + trust < 80
						? "distrust"
						: undefined;
		if (reason) {
			memory.refuse({
				kind: "refusal",
				speaker: actor,
				other: target,
				reason,
				tick: now,
			});
			return;
		}
		if (kind === "rescue" && captured && guard !== undefined) {
			const camp = campEncounter(
				setup,
				options()
					.filter(({ canFight }) => canFight)
					.map(({ id }) => id),
				guard,
			);
			if (!camp) return;
			memory.observe({
				kind: "setOutToRescue",
				speaker: actor,
				other: target,
				tick: now,
				fallTick: fallen.get(target),
			});
			raid = { actor, target };
			combat = createCombat(camp, nextRaidSeed(), failure.members);
			tickOffset = now;
			settled = false;
			atRaiderCamp = true;
			unavailable.clear();
			const raidingParty = new Set(camp.fighters.map(({ id }) => id));
			for (const { id } of roster) {
				if (!raidingParty.has(id)) unavailable.add(id);
			}
			return;
		}
		recordDecision(kind, actor, target);
	}

	function recordDecision(
		kind: "rescue" | "leave",
		actor: number,
		target: number,
	) {
		const now = tick();
		const fallTick = fallen.get(target);
		const rescued = kind === "rescue";
		const captivity = failure.casualties.get(target) === "captured";
		resolved.set(target, rescued ? "rescued" : "left");
		if (rescued) failure.rescue(target);
		else failure.leave(target);
		const experience: Memory = {
			kind: rescued ? "savedMe" : "abandonedMe",
			speaker: target,
			other: actor,
			tick: now,
			fallTick,
			captivity: captivity || undefined,
		};
		const decision: Memory = {
			...experience,
			kind: rescued ? "savedAlly" : "leftAlly",
			speaker: actor,
			other: target,
		};
		memory.observe(experience);
		memory.observe(decision);
		memory.story(rescued ? "return" : "betrayal", decision);
		if (!rescued) {
			memory.warn(experience);
			for (const witness of options()) {
				if (witness.id === actor) continue;
				const witnessed: Memory = {
					kind: "leftAlly",
					speaker: witness.id,
					other: actor,
					tick: now,
					fallTick,
					leftBehind: target,
				};
				memory.observe(witnessed);
				memory.warn(witnessed);
			}
		}
	}

	return {
		get tick() {
			return tick();
		},
		snapshot: () => ({ ...combat.snapshot(), tick: tick() }),
		setStance: (...args: Parameters<typeof combat.setStance>) =>
			combat.setStance(...args),
		setFormation: (...args: Parameters<typeof combat.setFormation>) =>
			combat.setFormation(...args),
		focus: (...args: Parameters<typeof combat.focus>) => combat.focus(...args),
		forecast: (...args: Parameters<typeof combat.forecast>) =>
			combat.forecast(...args),
		advance(elapsed: number) {
			const events = observe(
				combat
					.advance(elapsed)
					.map((event) => ({ ...event, tick: tickOffset + event.tick })),
			);
			settle();
			return events;
		},
		rally: () =>
			observe(
				combat
					.rally("company")
					.map((event) => ({ ...event, tick: tickOffset + event.tick })),
			),
		order,
		wait() {
			if (settled) failure.wait();
		},
		escape(id: number) {
			if (settled) failure.escape(id);
		},
		squad() {
			return {
				...memory.snapshot(tick()),
				fallen: [...fallen.keys()],
				resolved: [...resolved.entries()],
				options: options(),
				casualties: [...failure.casualties.entries()],
				health: [...failure.members.values()].map(
					({ id, hand, bleeding, wounds, splinted }) => ({
						id,
						hand,
						bleeding,
						wounds: { ...wounds },
						splinted,
					}),
				),
				day: failure.day,
				waiting: settled && failure.canWait(),
				escapees: settled ? failure.escapees() : [],
			};
		},
	};
}

export type SquadSnapshot = ReturnType<
	ReturnType<typeof createSquadCombat>["squad"]
>;
