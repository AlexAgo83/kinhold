import type { Dog, PackEvent, Prey } from "./pack";
import { gap, standing } from "./pack-rules";
import type { MapPoint } from "./point";

/**
 * Deer: game that never attacks. A herd grazes, lifts its heads when someone comes within noticing distance
 * (shorter for a sneaking member, one downwind of it or a perceptive one), bolts once they come closer, runs
 * to a safe distance and settles back to grazing. A wounded deer runs too and bleeds out where it stops.
 * They share the pack's list, so members strike them, and their bodies are left, as for any hostile.
 */

const deerHealth = 60;
/** How far a deer notices a member walking by, in metres, before gait, wind and perception. */
const notice = 20;
const gaitNotice = { sneak: 0.3, walk: 1, run: 1.4 } as const;
/** It bolts once someone comes within this share of its noticing distance. */
const bolt = 0.5;
/** Metres a second: grazing steps, and the gallop, slower on hurt legs. */
const grazePace = 0.8;
const fleePace = 8;
/** It runs until every member is this far, then settles. */
const safe = 40;
/** Seconds without anyone in sight before an alert deer grazes again. */
const calm = 3;
/** Health points a wounded deer loses a second for each point of the blows it took. */
const bleedRate = 0.06;

/** A herd of `count` deer grazing round a point, all of one band. */
export const deerHerd = (
	centre: MapPoint,
	count: number,
	band: number,
): Dog[] =>
	Array.from({ length: count }, (_, index) => ({
		x: centre.x + Math.sin(index * 2.4) * 2.5,
		y: centre.y + Math.cos(index * 2.4) * 2.5,
		heading: index * 1.3,
		health: deerHealth,
		maxHealth: deerHealth,
		melee: 0,
		parry: 2,
		state: "graze",
		next: 0,
		kind: "deer",
		band,
	}));

export const isDeer = (dog: Dog) => dog.kind === "deer";

/**
 * How close a member comes before a deer notices them, in metres. `wind` is the bearing the wind blows
 * toward (radians on the map, 0 is +x): a member it blows toward, downwind, is not smelt, one it blows from is.
 */
export function noticeDistance(deer: MapPoint, member: Prey, wind: number) {
	const away = Math.atan2(member.y - deer.y, member.x - deer.x);
	// 1 straight downwind of the deer, -1 straight upwind.
	const downwind = Math.cos(away - wind);
	const scent = 1 - 0.4 * downwind;
	const perception = member.profile.stats.perception?.level ?? 0;
	const keen = Math.max(0.6, 1 - perception / 40);
	return notice * gaitNotice[member.gait ?? "walk"] * scent * keen;
}

export const boltDistance = (deer: MapPoint, member: Prey, wind: number) =>
	noticeDistance(deer, member, wind) * bolt;

const living = (dog: Dog) => dog.state !== "dead" && dog.state !== "gone";

/**
 * One step of a deer. `wind` as for `noticeDistance`. Returns the events of its death, if it bleeds out:
 * a `strike` with no member, which leaves the body as a blow would.
 */
export function stepDeer(
	deer: Dog,
	index: number,
	herd: readonly Dog[],
	company: readonly Prey[],
	clock: number,
	dt: number,
	random: () => number,
	wind: number,
): PackEvent[] {
	if (!living(deer)) return [];
	const wounded = deer.health < deer.maxHealth;
	if (wounded) {
		deer.health -= (deer.maxHealth - deer.health) * bleedRate * dt;
		if (deer.health <= 0) {
			deer.health = 0;
			deer.state = "dead";
			return [{ type: "bled", dog: index }];
		}
	}
	const near = company
		.filter(standing)
		.reduce<Prey | undefined>(
			(best, member) =>
				!best || gap(deer, member) < gap(deer, best) ? member : best,
			undefined,
		);
	const distance = near ? gap(deer, near) : Number.POSITIVE_INFINITY;
	const startled = company.some(
		(member) =>
			standing(member) && gap(deer, member) < boltDistance(deer, member, wind),
	);
	const band = herd.filter(
		(other) => other.band === deer.band && living(other),
	);
	// A bolting deer takes its herd with it; a hit one runs whatever it saw.
	if (
		startled ||
		(wounded && deer.state !== "flee" && distance < safe) ||
		band.some(
			(other) =>
				other !== deer && other.state === "flee" && gap(other, deer) < 15,
		)
	)
		deer.state = "flee";
	if (deer.state === "flee") {
		if (!near || distance >= safe) {
			deer.state = "alert";
			deer.rest = clock + calm;
			return [];
		}
		const dx = deer.x - near.x;
		const dy = deer.y - near.y;
		const length = Math.hypot(dx, dy) || 1;
		// Hurt legs slow it, as they slow a fleeing wolf.
		const pace =
			fleePace * Math.max(0.4, 1 - (deer.legs ?? 0) / deer.maxHealth);
		deer.x += (dx / length) * pace * dt;
		deer.y += (dy / length) * pace * dt;
		deer.heading = Math.atan2(dx, dy);
		return [];
	}
	const seen = company.some(
		(member) =>
			standing(member) &&
			gap(deer, member) < noticeDistance(deer, member, wind),
	);
	if (seen && near) {
		deer.state = "alert";
		deer.rest = clock + calm;
		deer.bound = undefined;
		deer.heading = Math.atan2(near.x - deer.x, near.y - deer.y);
		return [];
	}
	if (deer.state === "alert" && clock < (deer.rest ?? 0)) return [];
	graze(deer, band, clock, dt, random);
	return [];
}

/** Grazing: it eats where it stands for a while, then steps a few metres off, keeping near its herd's first deer. */
function graze(
	deer: Dog,
	band: readonly Dog[],
	clock: number,
	dt: number,
	random: () => number,
) {
	const lead = band[0] ?? deer;
	if (!deer.bound) {
		if (deer.state !== "graze") {
			deer.state = "graze";
			deer.rest = clock + 4 + random() * 8;
		}
		if (clock < (deer.rest ?? 0)) return;
		const turn = random() * 2 * Math.PI;
		const length = 2 + random() * 5;
		const home = lead === deer ? deer : lead;
		deer.bound = {
			x: home.x + Math.sin(turn) * length,
			y: home.y + Math.cos(turn) * length,
		};
	}
	deer.state = "roam";
	const left = gap(deer, deer.bound);
	const step = Math.min(left, grazePace * dt);
	if (left > 1e-6) {
		deer.heading = Math.atan2(deer.bound.x - deer.x, deer.bound.y - deer.y);
		deer.x += ((deer.bound.x - deer.x) / left) * step;
		deer.y += ((deer.bound.y - deer.y) / left) * step;
	}
	if (left <= step + 1e-6) {
		deer.bound = undefined;
		deer.state = "graze";
		deer.rest = clock + 4 + random() * 8;
	}
}
