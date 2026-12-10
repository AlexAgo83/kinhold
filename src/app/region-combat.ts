import type { Stance } from "../sim/combat";
import type { Dog } from "../sim/pack";
import type { InspectedHostile } from "../ui/hostile-card";
import type { regionPackSession } from "./region-pack-session";

/** The stance the chosen members share, or undefined when they differ. */
export function combatState(
	pack: ReturnType<typeof regionPackSession>,
	chosen: readonly number[],
) {
	const shared = new Set(chosen.map((index) => pack.stance(index)));
	return shared.size === 1 ? ([...shared][0] as Stance) : undefined;
}

/** What the hostile sheet shows of the dog looked at, with the name of the member it hunts. */
export function inspectedHostile<Format>(
	dog: Dog | undefined,
	company: readonly { name(format: Format): string }[],
	format: Format,
): InspectedHostile | undefined {
	if (!dog || dog.state === "dead" || dog.state === "gone") return undefined;
	const hunting = dog.state === "chase" || dog.state === "bite";
	const prey =
		hunting && dog.prey !== undefined ? company[dog.prey] : undefined;
	return {
		kind: dog.kind ?? "dog",
		health: dog.health,
		maxHealth: dog.maxHealth,
		weapon: dog.weapon ?? (dog.kind === "deer" ? "none" : "bite"),
		state: dog.state,
		prey: prey?.name(format),
	};
}
