import type { Gait } from "./field-orders";
import type { Dog } from "./pack";
import type { MapPoint } from "./point";

/** Metres a wanderer covers a second at its own pace: a man walks, a wolf trots. */
const roamPace = (dog: Dog) => (dog.kind === "bandit" ? 1.3 : 1.8);
/** How far a wanderer notices a member walking by, in metres: a wolf scents further than a man sees. */
const notice = (dog: Dog) => (dog.kind === "bandit" ? 14 : 18);
/** A sneaking member is seen at half the distance, a running one from further off. */
const gaitNotice: Record<Gait, number> = { sneak: 0.5, walk: 1, run: 1.4 };

/** The share of the noticing distance a level 100 Stealth takes off: level 1 is almost unchanged. */
const stealthCut = 0.4;

/**
 * How close a member walking at `gait` comes before a wanderer turns on them; another hostile at the walking
 * distance. The member's Stealth level (1 to 100) shortens it.
 */
export const aggro = (dog: Dog, gait: Gait = "walk", stealth = 1) =>
	notice(dog) * gaitNotice[gait] * (1 - (stealthCut * stealth) / 100);

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** Somewhere 12 to 30 metres off on walkable ground, or none after a few tries. */
function nextBound(
	dog: Dog,
	random: () => number,
	walkable?: (x: number, y: number) => boolean,
) {
	for (let attempt = 0; attempt < 4; attempt++) {
		const turn = random() * 2 * Math.PI;
		const length = 12 + random() * 18;
		const point = {
			x: dog.x + Math.sin(turn) * length,
			y: dog.y + Math.cos(turn) * length,
		};
		if (!walkable || walkable(point.x, point.y)) return point;
	}
	return undefined;
}

/**
 * One step of a wanderer that hunts nothing: the first roaming member of its band walks to a point some way
 * off, stands a few seconds there and picks another; the others keep their place around that point.
 */
export function roam(
	dog: Dog,
	dogs: readonly Dog[],
	clock: number,
	dt: number,
	random: () => number,
	walkable?: (x: number, y: number) => boolean,
) {
	dog.state = "roam";
	if (dog.rest !== undefined && clock < dog.rest) return;
	dog.rest = undefined;
	const band = dogs.filter(
		(other) => other.band === dog.band && other.state === "roam",
	);
	const lead = band[0];
	const rank = band.indexOf(dog);
	if (lead !== dog) dog.bound = undefined;
	else dog.bound ??= nextBound(dog, random, walkable);
	const bound = lead?.bound;
	if (!bound) {
		if (lead === dog) dog.rest = clock + 2;
		return;
	}
	const goal =
		rank > 0
			? {
					x: bound.x + Math.sin(rank * 2.1) * 2.4,
					y: bound.y + Math.cos(rank * 2.1) * 2.4,
				}
			: bound;
	const left = gap(dog, goal);
	if (left < 0.3) {
		if (lead === dog) {
			dog.bound = undefined;
			dog.rest = clock + 2 + random() * 5;
		}
		return;
	}
	const step = Math.min(left, roamPace(dog) * dt);
	const x = dog.x + ((goal.x - dog.x) / left) * step;
	const y = dog.y + ((goal.y - dog.y) / left) * step;
	if (walkable && !walkable(x, y)) {
		if (lead === dog) dog.bound = undefined;
		return;
	}
	dog.heading = Math.atan2(goal.x - dog.x, goal.y - dog.y);
	dog.x = x;
	dog.y = y;
}
