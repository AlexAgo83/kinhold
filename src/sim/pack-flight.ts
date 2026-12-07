import { drawPart, type Weapon } from "./combat";

/** How fast a hostile runs away, in metres a second, with sound legs. */
export const fleeSpeed = 6.5;
/** Leg wounds, as a share of a hostile's health, that leave it hobbling at its slowest. */
const lameShare = 0.3;
/** The slowest a hostile with ruined legs still runs, as a share of its sound pace. */
const slowest = 0.2;

/** How fast a fleeing hostile runs: the more its legs are hurt, the slower, down to a fifth of its pace. */
export function fleePace(dog: { legs?: number; maxHealth: number }) {
	const lame = Math.min(1, (dog.legs ?? 0) / (dog.maxHealth * lameShare));
	return fleeSpeed * (1 - (1 - slowest) * lame);
}

/**
 * Whether a blow that landed struck the legs. `roll` is the draw that made it land, under `chance`: scaled
 * back to a fresh draw, it picks the part as blows on members do, so no extra draw shifts the fight's dice.
 */
export const onLegs = (roll: number, chance: number, weapon: Weapon) =>
	drawPart(chance > 0 ? roll / chance : 0, weapon, 0).endsWith("Leg");
