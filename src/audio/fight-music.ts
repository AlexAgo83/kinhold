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

/** Draws once on entering a cue, remembering the previous choice for each role. */
export function fightTrackPicker(
	tracks: readonly { role: FightCue; file: string }[],
	random = Math.random,
) {
	const last: Partial<Record<FightCue, string>> = {};
	return (role: FightCue) => {
		const pool = tracks.filter((track) => track.role === role && track.file);
		const choices =
			pool.length > 1 ? pool.filter(({ file }) => file !== last[role]) : pool;
		const track = choices[Math.floor(random() * choices.length)];
		if (track) last[role] = track.file;
		return track;
	};
}
