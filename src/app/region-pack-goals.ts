import { fieldItems } from "../../content/field-inventory";
import type { Stance } from "../sim/combat";
import { type FieldProfile, maximumCondition } from "../sim/field-character";
import { gaitPace } from "../sim/field-orders";
import { REAL_PER_SIMULATION } from "../sim/game-clock";
import { carriedGrams, carryLimit, encumbrance } from "../sim/inventory";
import { type Dog, reach, runPace } from "../sim/pack";
import {
	choose,
	circlePoint,
	claimPlace,
	placePoint,
	places as placesFor,
	reelTime,
	ringPlaces,
	servingOrder,
	steer,
	type Threat,
	threatSwitch,
	waitPoint,
} from "../sim/pack-aim";
import { fleePace } from "../sim/pack-flight";
import { busy } from "../sim/pack-hunt";
import type { MapPoint } from "../sim/point";
import { gap, outside } from "./region-pack-support";

/** How far a runner makes for, away from the hostile nearest them, in metres. */
const runAway = 15;
/** Members leave hostiles farther than this alone, in metres. */
const sight = 25;
/** A member with either leg below this share of its condition stops chasing fleeing hostiles. */
const chaseLegs = 0.5;

/**
 * How fast a member on the attack runs after a fleeing hostile, in metres a game second: their gait's pace
 * with agility and load, as they walk; nothing with a leg below half, overloaded, or on another stance.
 */
export function chasePace(
	member:
		| {
				fieldCharacter: {
					save(): {
						profile: FieldProfile;
						inventory: Parameters<typeof carriedGrams>[0];
					};
					paceFactor(): number;
				};
				orders: { gait: keyof typeof gaitPace };
		  }
		| undefined,
	stance: Stance = "attack",
) {
	if (!member) return 0;
	const { profile, inventory } = member.fieldCharacter.save();
	const load = encumbrance(
		carriedGrams(inventory, fieldItems),
		carryLimit(profile.stats.strength.level),
	);
	const legs =
		Math.min(profile.health.leftLeg, profile.health.rightLeg) /
		maximumCondition;
	if (stance !== "attack" || load === "overloaded" || legs < chaseLegs)
		return 0;
	return (
		gaitPace[member.orders.gait] *
		REAL_PER_SIMULATION *
		member.fieldCharacter.paceFactor()
	);
}

/**
 * Where a hostile will be by the time a member at `pace` reaches it, at most a second ahead: a fleer or a
 * hunter running elsewhere keeps running along its heading, one biting or coming at the member stays put.
 */
function ahead(dog: Dog, from: MapPoint, pace: number): MapPoint {
	// One coming at the member is met where it stands: leading it would back the member away as it closes.
	const toward =
		Math.sin(dog.heading) * (from.x - dog.x) +
		Math.cos(dog.heading) * (from.y - dog.y);
	if (toward > 0) return { x: dog.x, y: dog.y };
	const time = Math.min(1, pace > 0 ? gap(dog, from) / pace : 1);
	const run = runPace(dog) * time;
	return {
		x: dog.x + Math.sin(dog.heading) * run,
		y: dog.y + Math.cos(dog.heading) * run,
	};
}

/** What the members' choice of targets keeps from one step to the next (docs/design/combat/targeting.md). */
export type MemberAim = {
	/** The hostile each member is set on. */
	targets: Map<number, Dog>;
	/** Members the player sent at their target: it sticks whatever the threat, past the places cap. */
	manual: Set<number>;
	/** The place each member holds round its target (`claimPlace`). */
	places: Map<number, number>;
	/** The damage each hostile (by index) has dealt each member lately. */
	threat: Map<number, Threat>;
	/** When each member last turned to another hostile by threat. */
	switched: Map<number, number>;
	/** Since when each member has waited, every hostile in sight being full. */
	waiting: Map<number, number>;
	/** The fight clock of the last blow each member took: reeling, they leave their place to a waiter. */
	hits: Map<number, number>;
	/** Where each member was told to hold, or to fall back to (docs/design/combat/orders.md). */
	posts: Map<number, Post>;
	/** The fight clock, in seconds. */
	clock: number;
};

export const memberAim = (): MemberAim => ({
	targets: new Map(),
	manual: new Set(),
	places: new Map(),
	threat: new Map(),
	switched: new Map(),
	waiting: new Map(),
	hits: new Map(),
	posts: new Map(),
	clock: 0,
});
/** A point a member holds, or runs for when `fallBack`, then holds. */
type Post = { at: MapPoint; fallBack: boolean };
/** A member within this many metres of its post stands on it. */
const postReach = 0.5;
/** One falling back holds the point once there: its stance turns to hold. */
export function settlePosts(
	aim: MemberAim,
	places: readonly (MapPoint | undefined)[],
	stances: Stance[],
) {
	for (const [member, post] of aim.posts) {
		const at = places[member];
		if (post.fallBack && at && gap(post.at, at) <= postReach) {
			post.fallBack = false;
			stances[member] = "hold";
		}
	}
}

/**
 * Where each member makes for, every step of the fight, by the rules of docs/design/combat/targeting.md. An
 * attacker keeps its target, a hostile in sight still fighting or a fleer it can outrun (faster at its `pace`),
 * until it falls, runs out of sight, gets away or the stance changes, and turns to another only by threat (never
 * a target the player gave). One without a target takes the cheapest hostile with a free place (`choose`): a man
 * takes one attacker, a wolf two, one while it strikes or reels; one with every hostile full waits on a ring
 * outside reach. It aims where the target will be (`ahead`), at a place round it at a fixed bearing that it
 * keeps, so it never circles; one already in reach holds where it stands. A runner gets away from the nearest
 * living hostile; nothing for the others, or for those `out` of the fight.
 */
export function memberGoals(
	dogs: readonly Dog[],
	places: readonly (MapPoint | undefined)[],
	stances: readonly Stance[],
	out: (member: number) => boolean,
	pace: (member: number) => number = () => 0,
	aim: MemberAim = memberAim(),
) {
	const { targets, manual, clock } = aim;
	// Deer are game: a member goes for one only when set on it.
	const living = dogs.filter(
		({ state, kind }) =>
			kind !== "deer" &&
			state !== "dead" &&
			state !== "gone" &&
			state !== "flee",
	);
	const fair = (dog: Dog | undefined, index: number, at: MapPoint) =>
		!!dog &&
		dogs.includes(dog) &&
		dog.state !== "dead" &&
		dog.state !== "gone" &&
		(dog.kind !== "deer" ||
			(manual.has(index) && targets.get(index) === dog)) &&
		gap(dog, at) <= sight &&
		(dog.state !== "flee" || pace(index) > fleePace(dog));
	const wolf = (dog: Dog) => dog.kind !== "bandit";
	const load = new Map<Dog, number>();
	const add = (dog: Dog, change: number) =>
		load.set(dog, (load.get(dog) ?? 0) + change);
	const attacking = (index: number) =>
		!!places[index] && !out(index) && stances[index] === "attack";
	// More members on the attack than hostiles still fighting: a man takes two of them, so none stands idle.
	const outnumbering =
		places.filter((_, index) => attacking(index)).length > living.length;
	const cap = (dog: Dog) =>
		placesFor(wolf(dog), busy(dog, clock), outnumbering);
	const open = (dog: Dog) => (load.get(dog) ?? 0) < cap(dog);
	// Those who keep their target first, then turns by threat, then the rest served by the queue.
	const need: number[] = [];
	/** Members whose target counts them in its load: all but those reeling. */
	const counted = new Set<number>();
	places.forEach((at, index) => {
		const kept = targets.get(index);
		if (!at || !attacking(index) || !fair(kept, index, at)) {
			targets.delete(index);
			manual.delete(index);
			aim.places.delete(index);
			if (at && attacking(index)) need.push(index);
			else aim.waiting.delete(index);
			return;
		}
		// One reeling from a blow leaves its place free for a waiter to step into.
		const reeling =
			clock - (aim.hits.get(index) ?? Number.NEGATIVE_INFINITY) < reelTime;
		if (reeling) return;
		add(kept as Dog, 1);
		counted.add(index);
	});
	places.forEach((at, index) => {
		const kept = targets.get(index);
		if (!at || !kept || manual.has(index)) return;
		const to = threatSwitch(
			dogs.indexOf(kept),
			aim.threat.get(index),
			clock,
			aim.switched.get(index),
			(enemy) => fair(dogs[enemy], index, at) && open(dogs[enemy] as Dog),
		);
		const next = to === undefined ? undefined : dogs[to];
		if (!next) return;
		if (counted.has(index)) add(kept, -1);
		add(next, 1);
		counted.add(index);
		targets.set(index, next);
		aim.switched.set(index, clock);
		aim.places.delete(index);
	});
	// One whose target is out of reach turns on a hostile biting it in reach, past the places cap: it need not move.
	places.forEach((at, index) => {
		const kept = targets.get(index);
		if (!at || !kept || manual.has(index) || gap(kept, at) <= reach(wolf(kept)))
			return;
		const biter = dogs.find(
			(dog) =>
				dog.prey === index &&
				dog.state === "bite" &&
				gap(dog, at) <= reach(wolf(dog)) + 0.4,
		);
		if (!biter || biter === kept) return;
		if (counted.has(index)) add(kept, -1);
		add(biter, 1);
		counted.add(index);
		targets.set(index, biter);
		aim.switched.set(index, clock);
		aim.places.delete(index);
	});
	const nearest = (index: number) =>
		Math.min(...living.map((dog) => gap(dog, places[index] as MapPoint)));
	need.sort(servingOrder((index) => aim.waiting.get(index), nearest));
	for (const index of need) {
		const at = places[index] as MapPoint;
		const chosen = choose(
			at,
			dogs.map((dog) =>
				fair(dog, index, at)
					? {
							x: dog.x,
							y: dog.y,
							load: load.get(dog) ?? 0,
							cap: cap(dog),
							wound: 1 - dog.health / dog.maxHealth,
							range: sight,
						}
					: undefined,
			),
		);
		const dog = chosen === undefined ? undefined : dogs[chosen];
		if (!dog) {
			if (dogs.some((other) => fair(other, index, at)))
				aim.waiting.set(index, aim.waiting.get(index) ?? clock);
			else aim.waiting.delete(index);
			continue;
		}
		targets.set(index, dog);
		aim.waiting.delete(index);
		add(dog, 1);
	}
	// Where members already stand or are going this step: a place within a body's width of one, or of another hostile, is not taken.
	const claimed: MapPoint[] = [];
	return places.map((at, index): MapPoint | undefined => {
		if (!at || out(index)) return undefined;
		if (stances[index] === "attack") {
			const target = targets.get(index);
			if (!target) {
				// Every hostile in sight is full: go to the ring outside reach of the nearest and circle it, ready to step in.
				const near = living.reduce<Dog | undefined>(
					(best, dog) => (!best || gap(dog, at) < gap(best, at) ? dog : best),
					undefined,
				);
				if (!near || !aim.waiting.has(index)) return undefined;
				const point = waitPoint(near, at, reach(wolf(near)));
				if (point !== at) return point;
				// A stride round the ring each step; neighbours turn opposite ways.
				return circlePoint(near, at, reach(wolf(near)), 1, index % 2 ? -1 : 1);
			}
			// Close enough to strike: hold the place instead of steering to a slot round the target, unless another member
			// stands on it, who then makes for a place of their own.
			if (
				target.state !== "flee" &&
				gap(target, at) <= reach(wolf(target)) &&
				places.every(
					(other, other_index) =>
						other_index === index || !other || gap(other, at) >= 0.8,
				)
			) {
				claimed.push(at);
				return undefined;
			}
			const lead = ahead(target, at, pace(index));
			if (target.state === "flee") return lead;
			const count = ringPlaces(wolf(target));
			const radius = reach(wolf(target)) * 0.9;
			const taken = new Set<number>();
			for (const [other, place] of aim.places)
				if (other !== index && targets.get(other) === target) taken.add(place);
			for (let place = 0; place < count; place++) {
				const point = placePoint(lead, place, count, radius);
				if (
					claimed.some((other) => gap(other, point) < 0.9) ||
					living.some((dog) => dog !== target && gap(dog, point) < 0.9)
				)
					taken.add(place);
			}
			const place = claimPlace(
				lead,
				at,
				taken,
				count,
				radius,
				aim.places.get(index),
			);
			aim.places.set(index, place);
			const point = placePoint(lead, place, count, radius);
			// Never inside the body: past a wolf's snout or haunches, the place moves out to its edge.
			const edge = outside({ ...target, ...lead }, point);
			const goal = gap(edge, lead) > gap(point, lead) ? edge : point;
			claimed.push(goal);
			return steer(
				at,
				goal,
				// The target too, by as much as its place leaves: a place behind it is reached round it.
				dogs.flatMap((dog) =>
					dog.state === "dead" || dog.state === "gone"
						? []
						: [
								{
									x: dog.x,
									y: dog.y,
									clear: Math.min(
										dog.kind === "bandit" ? 1.2 : 1.5,
										dog === target
											? gap(dog, goal) - 0.1
											: Number.POSITIVE_INFINITY,
									),
								},
							],
				),
			);
		}
		// One holding a post walks back to it; one falling back runs for it, past the hostiles.
		const post = aim.posts.get(index);
		if (post) return gap(post.at, at) > postReach ? post.at : undefined;
		const near = living.reduce<Dog | undefined>(
			(best, dog) => (!best || gap(dog, at) < gap(best, at) ? dog : best),
			undefined,
		);
		if (!near || gap(near, at) > sight || stances[index] !== "flee")
			return undefined;
		const length = gap(near, at) || 1;
		return {
			x: at.x + ((at.x - near.x) / length) * runAway,
			y: at.y + ((at.y - near.y) / length) * runAway,
		};
	});
}
