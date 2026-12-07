import type { Stance } from "../sim/combat";
import type { regionPackSession } from "./region-pack-session";

/** The stance the chosen members share, or undefined when they differ. */
export function combatState(
	pack: ReturnType<typeof regionPackSession>,
	chosen: readonly number[],
) {
	const shared = new Set(chosen.map((index) => pack.stance(index)));
	return shared.size === 1 ? ([...shared][0] as Stance) : undefined;
}
