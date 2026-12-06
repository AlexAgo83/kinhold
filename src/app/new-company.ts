import { storedCompany } from "../ui/companions";
import type { StartingMember } from "./region-company";

/**
 * The members a new game starts with: the group the creator saved, the player's character first.
 * Browser tests start with the one character unless they ask for the companions, as a bigger group
 * is slow on software WebGL; the switch lives only in the test clock, never in the game.
 */
export function newCompany(): StartingMember[] {
	const stored = storedCompany();
	if (!stored) return [{ character: null }];
	const clock = window.kinfallTestClock;
	const members =
		clock && !clock.companions ? stored.members.slice(0, 1) : stored.members;
	return members.map((character) => ({ character }));
}
