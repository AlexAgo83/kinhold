import { storedCompany } from "../ui/companions";
import type { StartingMember } from "./region-company";

/**
 * The members a new game starts with: the group the creator saved, the player's character first.
 * The player starts alone unless the game setting "start with 3" is on; browser tests start with the
 * one character unless they ask for the companions, as a bigger group is slow on software WebGL, and
 * the test clock then overrides the setting.
 */
export function newCompany(startWithThree = false): StartingMember[] {
	const stored = storedCompany();
	if (!stored) return [{ character: null }];
	const clock = window.kinfallTestClock;
	const three = clock ? clock.companions === true : startWithThree;
	const members = three ? stored.members : stored.members.slice(0, 1);
	return members.map((character) => ({ character }));
}
