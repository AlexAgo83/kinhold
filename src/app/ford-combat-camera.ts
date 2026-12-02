import type { CombatSnapshot } from "../sim/combat";
import type { CombatEvent } from "../sim/combat-types";

type Fighter = CombatSnapshot["fighters"][number];
type Camera = {
	frameFight(fighters: readonly Fighter[]): void;
	nudge(point: Fighter): void;
};

export function fordCombatCamera() {
	let engaged = false;
	let previousTelegraph = new Set<number>();
	return {
		reset() {
			engaged = false;
			previousTelegraph.clear();
		},
		update(
			rig: Camera,
			fighters: readonly Fighter[],
			ids: ReadonlySet<number>,
			threat: boolean,
			events: readonly CombatEvent[],
		) {
			const lookup = (id: number | undefined) =>
				fighters.find((fighter) => fighter.id === id);
			if (!threat) engaged = false;
			const windups = fighters.filter(({ phase }) => phase === "windUp");
			if (!engaged && windups.length) {
				engaged = true;
				const involved = new Set(
					windups.flatMap(({ id, target }) => [id, target]),
				);
				rig.frameFight(
					fighters.filter(({ id }) => involved.has(id) || ids.has(id)),
				);
			}
			const impact = events.findLast(
				(event) =>
					(event.type === "down" && lookup(event.target)?.side === "company") ||
					(event.type === "hit" &&
						(event.injury === "broken" || event.injury === "destroyed")),
			);
			const cue =
				lookup(impact?.target) ??
				windups.find(({ weapon }) => weapon === "spear");
			if (cue && (impact || !previousTelegraph.has(cue.id))) rig.nudge(cue);
			previousTelegraph = new Set(windups.map(({ id }) => id));
		},
	};
}
