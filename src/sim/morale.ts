import type { Stance } from "./combat";

// Morale runs from 0 to 100 (field-character.ts keeps it there). See docs/design/combat/morale.md.
/** At or above this a member is steady: they strike a little quicker. */
const steadyAt = 70;
/** Below this a member is shaken: they hesitate between blows. */
const shakenBelow = 40;
/** Below this a member wavers, and breaks once it lasts. */
const breakBelow = 15;
/** Fight seconds a member wavers before breaking and fleeing. */
const hesitation = 2;
const steadyCadence = 0.85;
/** Parry levels a steady member fights with on top of their own. */
const steadyParry = 2;
const shakenCadence = 1.4;
/** A blow costing this much health or more is a bad wound: it shakes more than a scratch. */
const badWound = 15;
const blowShake = 4;
const badWoundShake = 10;

/** How the member holds up: steady, calm, shaken or breaking, from their morale. */
export const mindState = (morale: number) =>
	morale >= steadyAt
		? "steady"
		: morale >= shakenBelow
			? "calm"
			: morale >= breakBelow
				? "shaken"
				: "breaking";

/** What the time between a member's blows is multiplied by: steady members press, shaken ones hesitate. */
export const strikeCadence = (morale: number) =>
	morale >= steadyAt ? steadyCadence : morale < shakenBelow ? shakenCadence : 1;

/** Parry levels morale adds: a steady member keeps their guard up better. */
export const parryBonus = (morale: number) =>
	morale >= steadyAt ? steadyParry : 0;

/** The morale a blow costs the member hit: a bad wound costs more. */
export const woundShake = (lost: number) =>
	-(lost >= badWound ? badWoundShake : blowShake);

/** What the rest of the company's morale gains or loses when a companion falls, a foe falls or runs, or a band breaks. */
export const moraleEvent = (event: "fallen" | "slain" | "routed" | "won") =>
	({ fallen: -10, slain: 6, routed: 6, won: 10 })[event];

/**
 * A member's nerve in a fight: since when they waver, the stance they had before breaking, and whether the player's
 * own order holds them while their morale is under the breaking line.
 */
export type Nerve = { wavering?: number; broke?: Stance; held?: boolean };

/**
 * One step of a member's nerve at fight clock `clock` (seconds): under the breaking line they waver, and after
 * `hesitation` seconds still under it they break and flee; a broken member rallies to their old stance once their
 * morale is back above the shaken line. Returns what happened, if anything.
 */
export function stepNerve(
	nerve: Nerve,
	morale: number,
	stance: Stance,
	clock: number,
): { stance: Stance; event?: "broke" | "rallied" } {
	// An order given under the breaking line holds until morale climbs back over it.
	if (nerve.held) {
		if (morale >= breakBelow) nerve.held = undefined;
		nerve.wavering = undefined;
		return { stance };
	}
	if (nerve.broke) {
		if (morale < shakenBelow) return { stance };
		const old = nerve.broke;
		nerve.broke = undefined;
		return { stance: old, event: "rallied" };
	}
	if (morale >= breakBelow || stance === "flee") {
		nerve.wavering = undefined;
		return { stance };
	}
	nerve.wavering ??= clock;
	if (clock - nerve.wavering < hesitation) return { stance };
	nerve.wavering = undefined;
	nerve.broke = stance;
	return { stance: "flee", event: "broke" };
}
