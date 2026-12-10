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

/** Which way a member at `at` faces in a fight: toward the hostile they strike (their own target in reach, else the nearest), if any. */
export function strikeHeading(
	dogs: readonly Dog[],
	at: MapPoint,
	own?: number,
) {
	const target = nearestDog(dogs, at, own);
	const dog = target === undefined ? undefined : dogs[target];
	return dog && Math.atan2(dog.x - at.x, dog.y - at.y);
}

/**
 * A living dog within reach of a member: their `own` target while it is, otherwise the nearest. A deer is
 * game, struck only by a member set on it.
 */
export function nearestDog(
	dogs: readonly Dog[],
	member: MapPoint,
	own?: number,
) {
	const inReach = (dog: Dog | undefined) =>
		!!dog &&
		dog.state !== "dead" &&
		dog.state !== "gone" &&
		!dog.spared &&
		gap(dog, member) <= reach(isWolf(dog)) + 0.4;
	if (own !== undefined && inReach(dogs[own])) return own;
	let best: number | undefined;
	dogs.forEach((dog, index) => {
		if (
			dog.state === "dead" ||
			dog.state === "gone" ||
			dog.spared ||
			dog.kind === "deer" ||
			gap(dog, member) > reach(isWolf(dog)) + 0.4
		)
			return;
		if (best === undefined || gap(dog, member) < gap(dogs[best] as Dog, member))
			best = index;
	});
	return best;
}
