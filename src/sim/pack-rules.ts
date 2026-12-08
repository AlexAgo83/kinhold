import { isDead } from "./field-character";
import type { Dog, Prey } from "./pack";
import type { MapPoint } from "./point";

/** Seconds a man covers at a run, against a dog's gallop. */
export const banditSpeed = 4.2;
export const chaseSpeed = 5.2;
/** How far a hostile sees, in metres. */
export const sight = 22;
/**
 * How far a blow reaches, centre to centre, in metres: a bite is a little longer than a swing, and as far again
 * against a wolf.
 */
export const reach = (wolf: boolean) => (wolf ? 2.1 : 1.8);
export const isWolf = (dog: Dog) => dog.kind !== "bandit";
export const standing = (prey: Prey) => !prey.down && !isDead(prey.profile);
export const standingDog = (dog: Dog) =>
	dog.state === "chase" || dog.state === "bite";
export const gap = (a: MapPoint, b: MapPoint) =>
	Math.hypot(a.x - b.x, a.y - b.y);
