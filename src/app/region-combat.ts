import type { Stance } from "../sim/combat";
import type { CombatState } from "../ui/combat-panel";
import type { regionPackSession } from "./region-pack-session";

/** What the combat panel shows: whether a fight is on, and the stance the chosen members share. */
export function combatState(
	pack: ReturnType<typeof regionPackSession>,
	chosen: readonly number[],
	paused: boolean,
): CombatState {
	const shared = new Set(chosen.map((index) => pack.stance(index)));
	return {
		engaged: pack.engaged(),
		paused,
		stance: shared.size === 1 ? ([...shared][0] as Stance) : undefined,
	};
}
