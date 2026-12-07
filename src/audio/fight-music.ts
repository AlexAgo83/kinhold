/** How close a fight is: none about, hostiles in view of the company, or hostiles on it. */
export type Threat = "none" | "near" | "fight";
/** The fight tracks: tension before, combat during, aftermath once it ends. */
export type FightCue = "tension" | "combat" | "aftermath";

/**
 * The fight track for this moment, given the one asked for last and whether music still plays.
 * Combat holds while hostiles stay about, so a lull does not drop back to tension; a fight that ends
 * plays the aftermath once, and a threat that leaves without a fight returns to silence.
 */
export function fightCue(
	threat: Threat,
	last: FightCue | undefined,
	playing: boolean,
): FightCue | undefined {
	if (threat === "fight") return "combat";
	if (threat === "near") return last === "combat" ? "combat" : "tension";
	if (last === "combat") return "aftermath";
	return last === "aftermath" && playing ? "aftermath" : undefined;
}

/** Hours of the night when a quiet company hears the close ambient: from 22:00 until 04:00. */
export const quietNight = (hour: number) => hour >= 22 || hour < 4;
