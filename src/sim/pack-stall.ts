import type { Dog } from "./pack";
import type { MapPoint } from "./point";

/** A hunter that covers less than this share of its stride is held up: by a body, the ground or the crowd. */
const held = 0.25;
/** Seconds held up before a hunter tries another place round its prey. */
const patience = 1;
/** Places tried before a hunter stops and waits, so it never runs on the spot for long. */
const detours = 3;
/** Seconds a hunter that gave up stands and watches its prey before it tries again: under three, so no fighter idles longer. */
const wait = 2.5;

/**
 * Follows the hunters that ran this step (`from` holds where each stood before it): one that barely moved for
 * `patience` seconds makes for its next place round its prey (`place`, counted in `detour`), and after `detours` tries it stands
 * and waits (`rest`, on the fight clock) instead of running in place. One that moves freely is reset.
 */
export function noteStalls(
	dogs: Dog[],
	from: readonly MapPoint[],
	dt: number,
	clock: number,
	speed: (dog: Dog) => number,
) {
	dogs.forEach((dog, index) => {
		const start = from[index];
		if (dog.state !== "chase" || !start || dt <= 0) {
			if (dog.state === "bite") dog.detour = undefined;
			dog.stall = undefined;
			return;
		}
		const moved = Math.hypot(dog.x - start.x, dog.y - start.y);
		if (moved >= held * speed(dog) * dt) {
			dog.stall = undefined;
			return;
		}
		dog.stall = (dog.stall ?? 0) + dt;
		if (dog.stall < patience) return;
		dog.stall = undefined;
		dog.detour = (dog.detour ?? 0) + 1;
		// It makes for the next place round its prey (`claimPlace` takes the next free one if that is held).
		if (dog.place !== undefined) dog.place += 1;
		if (dog.detour < detours) return;
		dog.detour = undefined;
		dog.rest = clock + wait;
		dog.state = "lurk";
	});
}
