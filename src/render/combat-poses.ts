import type { Weapon } from "../sim/combat";

/** The moves a fighter plays on a cue from the fight: its swing, how it meets a blow, its fall and its rise, plus the kneel of searching or binding a wound and the lid-lifting of a chest. */
export type CombatCue =
	| "strike"
	| "stab"
	| "punch"
	| "parry"
	| "dodge"
	| "stagger"
	| "down"
	| "rise"
	| "kneel"
	| "open";

/** Cues that play once and end, not loops: a change to or from one crossfades. */
export const combatPoses: ReadonlySet<string> = new Set<CombatCue>([
	"strike",
	"stab",
	"punch",
	"parry",
	"dodge",
	"stagger",
	"rise",
	"kneel",
	"open",
]);

/** The swing a weapon makes: a sword slashes, a knife stabs, fists punch, a bite is the wolf's strike. */
export const strikeCue = (weapon: Weapon): CombatCue =>
	weapon === "knife" ? "stab" : weapon === "fists" ? "punch" : "strike";

/**
 * How a defender meets a blow that misses: a man holding his ground, or whose Parade matches the attacker's
 * Mêlée, blocks it; anyone else, and every wolf, ducks or hops aside.
 */
export const missCue = (
	wolf: boolean,
	holding: boolean,
	parry: number,
	melee: number,
): CombatCue => (!wolf && (holding || parry >= melee) ? "parry" : "dodge");

/** Length of a wolf's dodge hop, in game milliseconds. */
export const hopTime = 500;

/**
 * Where a dodging wolf is `left` milliseconds before it lands, in metres: thrown back along its heading and up
 * in one arc, back on its feet at both ends.
 */
export function hop(left: number) {
	const t = Math.min(1, Math.max(0, 1 - left / hopTime));
	return {
		back: 0.4 * Math.sin(t * Math.PI),
		up: 0.25 * Math.sin(t * Math.PI),
	};
}

/** A pose that loops while it is held: a hostile's swing kept up through the fight, and a wolf's bite always. */
export const replays = (pose: string, repeat: boolean, wolf: boolean) =>
	(wolf && pose === "strike") ||
	(repeat && (pose === "strike" || pose === "stab" || pose === "punch"));
