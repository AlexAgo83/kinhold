import { createCombat } from "./combat.ts";
import { active } from "./combat-movement.ts";
import type { CombatEvent, CombatSetup } from "./combat-types.ts";
import { createSquadMemory, type Memory } from "./squad-memory.ts";

export type SquadOrder = "rescue" | "leave" | "share" | "take";

export function createSquadCombat(setup: CombatSetup, seed: number) {
	const combat = createCombat(setup, seed);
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

	function options() {
		const scene = combat.snapshot();
		if ((!scene.winner && scene.tick > 0) || scene.winner === "raiders")
			return [];
		const available = scene.fighters.filter(
			(fighter) =>
				fighter.side === "company" &&
				active(fighter) &&
				!memory.member(fighter.id)?.deserted,
		);
		const injured = [...fallen.keys()].filter((id) => !resolved.has(id));
		return available.map(({ id, resolve }) => ({
			id,
			resolve,
			injured,
			share: shares.has(id),
			companions: available
				.filter((fighter) => fighter.id !== id)
				.map((fighter) => ({ id: fighter.id, share: shares.has(fighter.id) })),
		}));
	}

	function order(kind: SquadOrder, actor: number, target: number) {
		const choice = options().find(({ id }) => id === actor);
		const member = memory.member(actor);
		if (!choice || !member) return;
		const tick = combat.tick;
		const companion = choice.companions.find(({ id }) => id === target);
		if (kind === "share" && companion && choice.share) {
			shares.delete(actor);
			memory.observe({
				kind: "sharedRations",
				speaker: target,
				other: actor,
				tick,
			});
		}
		if (kind === "take" && companion?.share) {
			shares.delete(target);
			const cause: Memory = {
				kind: "tookShare",
				speaker: target,
				other: actor,
				tick,
			};
			memory.observe(cause);
			memory.warn(cause);
		}
		if (kind !== "rescue" && kind !== "leave") return;
		if (!choice.injured.includes(target)) return;
		const fallTick = fallen.get(target);
		const opinion = memory.opinion(actor, target, tick);
		const trust =
			leader === undefined ? 0 : memory.opinion(actor, leader, tick);
		const reason =
			kind === "leave" && member.protectiveness + opinion >= 80
				? "bond"
				: kind === "rescue" &&
						Math.min(member.courage, choice.resolve) +
							member.protectiveness +
							opinion <
							85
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
				tick,
			});
			return;
		}
		const rescued = kind === "rescue";
		resolved.set(target, rescued ? "rescued" : "left");
		const experience: Memory = {
			kind: rescued ? "savedMe" : "abandonedMe",
			speaker: target,
			other: actor,
			tick,
			fallTick,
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
					tick,
					fallTick,
					leftBehind: target,
				};
				memory.observe(witnessed);
				memory.warn(witnessed);
			}
		}
	}

	return {
		...combat,
		get tick() {
			return combat.tick;
		},
		advance: (elapsed: number) => observe(combat.advance(elapsed)),
		rally: () => observe(combat.rally("company")),
		order,
		squad() {
			return {
				...memory.snapshot(combat.tick),
				fallen: [...fallen.keys()],
				resolved: [...resolved.entries()],
				options: options(),
			};
		},
	};
}

export type SquadSnapshot = ReturnType<
	ReturnType<typeof createSquadCombat>["squad"]
>;
