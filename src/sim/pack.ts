import {
	fightPace,
	hitChance,
	type Stance,
	strikeDamage,
	strikeInterval,
	type Weapon,
} from "./combat";
import type { BodyPart, FieldProfile } from "./field-character";
import type { Gait } from "./field-orders";
import { hurtHostile, type NpcGear, strength } from "./npc";

export { bandits } from "./npc";

import {
	addThreat,
	claimPlace,
	placePoint,
	ringPlaces,
	steer,
	type Threat,
} from "./pack-aim";
import { bite } from "./pack-bite";
import { fleePace, onLegs } from "./pack-flight";
import { aimHostiles, reeling, wait } from "./pack-hunt";
import { aggro, roam } from "./pack-roam";
import {
	banditSpeed,
	chaseSpeed,
	gap,
	isWolf,
	reach,
	sight,
	standing,
	standingDog,
} from "./pack-rules";
import { separate } from "./pack-spacing";
import { noteStalls } from "./pack-stall";
import { armForce } from "./wounds";

export { reach } from "./pack-rules";

import type { MapPoint } from "./point";

/** A ditchdog of the feral pack. Health, Mêlée and Parade follow the combat note. */
export type Dog = MapPoint & {
	heading: number;
	health: number;
	maxHealth: number;
	melee: number;
	parry: number;
	state: "lurk" | "roam" | "chase" | "bite" | "flee" | "gone" | "dead";
	/** Seconds on the fight clock when the next bite is due. */
	next: number;
	/** Index of the member being hunted. */
	prey?: number;
	/** Index of the hostile of the other kind being fought, while there is one. */
	foe?: number;
	/** A raider is a man with a blade; a dog has only its teeth. */
	kind?: "bandit";
	weapon?: Weapon;
	/** Picks the raider's look, and draws its character and gear (see `npcRaider`). */
	seed?: number;
	/** A raider is a character as a member is: its characteristics, body parts and wounds, and what it wears. */
	profile?: FieldProfile;
	gear?: NpcGear[];
	/** Damage points its worn gear takes off a blow on each part. */
	armor?: Partial<Record<BodyPart, number>>;
	/** Health points lost to blows on the legs: a fleeing hostile runs the slower for them (`fleePace`). */
	legs?: number;
	/** A fleeing hostile a member has caught up with: it turns and fights while they stay in reach. */
	caught?: boolean;
	/** Seconds a hunter has been held up on the spot (see `noteStalls`). */
	stall?: number;
	/** How many places round its prey a held-up hunter has moved on from. */
	detour?: number;
	/** Fight clock until which a hunter that gave up stands and watches instead of running. */
	rest?: number;
	/** A wanderer's band (see `pack-roamers`): it roams instead of lurking, and breaks with its own band only. */
	band?: number;
	/** Where the first roaming member of a band is walking to. */
	bound?: MapPoint;
	/** The place it holds round its prey (`claimPlace`): kept while it keeps the prey. */
	place?: number;
	/** The damage each member (by index) has dealt it lately, and when it last turned to another by threat. */
	threat?: Threat;
	switched?: number;
	/** Fight clock since which it has waited for a free place, every member in sight being taken. */
	waitSince?: number;
	/** Circling the wait ring this step: it walks round, facing its prey, instead of running. */
	circling?: boolean;
	/** Fight clock of the last blow it took and of the last it dealt: it reels, or is busy striking, for a moment. */
	hitAt?: number;
	struckAt?: number;
};

/** A member as the pack sees them: where they stand, what they carry and whether they can still fight. */
export type Prey = MapPoint & {
	profile: FieldProfile;
	weapon: Weapon;
	stance: Stance;
	down: boolean;
	/** Damage points the worn gear takes off a blow on each part. */
	armor?: Partial<Record<BodyPart, number>>;
	/** How fast the member runs after a fleeing hostile, in metres a second; without it they never catch one. */
	pace?: number;
	/** How the member moves: a wanderer sees a sneaking one from nearer (see `aggro`). */
	gait?: Gait;
	/** The hostile (by index) the member is set on: they strike it while it is in reach. */
	target?: number;
	/** Fight clock of the last blow they took: reeling, they do not parry. */
	hitAt?: number;
};

export type PackEvent =
	| {
			type: "bite";
			dog: number;
			member: number;
			hit: boolean;
			part?: string;
			lost?: number;
			bleeding?: boolean;
			down?: boolean;
			dead?: boolean;
			/** The worn gear stopped the whole blow: no wound. */
			absorbed?: boolean;
			/** The blow on the weapon arm made the member drop their blade (`dropsWeapon`). */
			dropped?: boolean;
	  }
	| {
			type: "strike";
			member: number;
			dog: number;
			hit: boolean;
			slain: boolean;
	  }
	| { type: "flee"; dog: number }
	| {
			type: "clash";
			dog: number;
			foe: number;
			hit: boolean;
			slain: boolean;
			lost: number;
	  }
	| { type: "broken"; group: "dog" | "bandit" };

export const ditchdogs = (centre: MapPoint, count = 3): Dog[] =>
	Array.from({ length: count }, (_, index) => ({
		x: centre.x + (index - (count - 1) / 2) * 2.2,
		y: centre.y + (index % 2) * 1.6,
		heading: 0,
		health: 75,
		maxHealth: 75,
		melee: 6,
		parry: 3,
		state: "lurk",
		next: 0,
		prey: undefined,
	}));

/** A dog that has run this far is gone for the night. */
const vanish = 45;
const fleeFraction = 0.3;
const packBreaks = 2;

/** A pack still on the field: some dog not yet dead or gone. */
export const packActive = (dogs: readonly Dog[]) =>
	dogs.some(({ state }) => state !== "gone" && state !== "dead");

/** A hunter that gave up stands where it is, facing its quarry, until its rest is over. */
const resting = (dog: Dog, clock: number) => {
	if (dog.rest !== undefined && clock >= dog.rest) dog.rest = undefined;
	if (dog.rest === undefined) return false;
	dog.state = "lurk";
	return true;
};

/**
 * Advances a pack and the company's answer by `dt` seconds of fight clock. The pack lurks until a standing
 * member is in sight, runs them down, bites on its own cadence, and breaks once two dogs are down; members in reach
 * strike back with their weapon unless they flee. Hostiles that close in are then kept apart (see `separate`).
 */
export function stepPack(
	dogs: Dog[],
	company: Prey[],
	clock: number,
	dt: number,
	random: () => number,
	hour: number,
	memberNext: number[],
	walkable?: (x: number, y: number) => boolean,
): PackEvent[] {
	const events: PackEvent[] = [];
	const broken = (crew: Crew) =>
		dogs.filter((dog) => crewOf(dog) === crew && dog.state === "dead").length >=
		packBreaks;
	const crews = [...new Set(dogs.map(crewOf))];
	const wasBroken = crews.map(broken);
	const from = dogs.map(({ x, y }) => ({ x, y }));
	aimHostiles(dogs, company, clock, dt);
	dogs.forEach((dog, index) => {
		if (dog.state === "dead" || dog.state === "gone") return;
		if (
			dog.state !== "flee" &&
			!dog.caught &&
			(broken(crewOf(dog)) || dog.health < dog.maxHealth * fleeFraction)
		) {
			dog.state = "flee";
			events.push({ type: "flee", dog: index });
		}
		if (dog.state === "flee" || dog.caught) {
			const away = company.reduce<Prey | undefined>(
				(near, prey) =>
					!near || gap(dog, prey) < gap(dog, near) ? prey : near,
				undefined,
			);
			// An attacker faster than it and in reach has caught it: it turns on them, and runs on once they drop
			// back. A slower one never closes, so a hostile breaking off in a fight gets away from walkers.
			const catcher = company.findIndex(
				(prey) =>
					standing(prey) &&
					prey.stance === "attack" &&
					(prey.pace ?? 0) > fleePace(dog) &&
					gap(dog, prey) <= reach(isWolf(dog)),
			);
			const held = company[catcher];
			dog.caught = held !== undefined;
			if (held) {
				dog.prey = catcher;
				dog.state = "bite";
				dog.heading = Math.atan2(held.x - dog.x, held.y - dog.y);
				bite(dog, index, catcher, held, clock, random, hour, events);
				return;
			}
			dog.state = "flee";
			const dx = away ? dog.x - away.x : 1;
			const dy = away ? dog.y - away.y : 0;
			const length = Math.hypot(dx, dy) || 1;
			dog.x += (dx / length) * fleePace(dog) * dt;
			dog.y += (dy / length) * fleePace(dog) * dt;
			dog.heading = Math.atan2(dx, dy);
			if (away && gap(dog, away) > vanish) dog.state = "gone";
			return;
		}
		dog.circling = undefined;
		const prey = dog.prey;
		const foe = pickFoe(dog, dogs);
		// A wanderer that turns on someone stops roaming at once.
		if (dog.state === "roam" && (prey !== undefined || foe !== undefined)) {
			dog.rest = undefined;
			dog.bound = undefined;
		}
		const near = (point: MapPoint | undefined) =>
			point ? gap(dog, point) : Number.POSITIVE_INFINITY;
		if (foe !== undefined && near(dogs[foe]) < near(company[prey ?? -1])) {
			dog.prey = undefined;
			dog.foe = foe;
			clash(dog, index, dogs[foe] as Dog, foe, clock, dt, random, hour, events);
			return;
		}
		dog.foe = undefined;
		if (prey === undefined && dog.waitSince !== undefined) {
			// Neighbours circle opposite ways, so two waiters do not walk into each other.
			wait(dog, company, dt, index % 2 ? -1 : 1);
			return;
		}
		if (prey === undefined && dog.band !== undefined) {
			dog.prey = undefined;
			roam(dog, dogs, clock, dt, random, walkable);
			return;
		}
		if (prey === undefined) {
			dog.state = "lurk";
			return;
		}
		dog.prey = prey;
		const target = company[prey] as Prey;
		const distance = gap(dog, target);
		dog.heading = Math.atan2(target.x - dog.x, target.y - dog.y);
		if (distance > reach(isWolf(dog))) {
			if (resting(dog, clock)) return;
			dog.state = "chase";
			const speed = dog.kind === "bandit" ? banditSpeed : chaseSpeed;
			// Each hunter of one member runs for its own place round them, at a fixed bearing it keeps: no circling.
			const count = ringPlaces(false);
			const radius = reach(isWolf(dog)) * 0.9;
			const taken = new Set<number>();
			for (const other of dogs)
				if (other !== dog && other.prey === prey && other.place !== undefined)
					taken.add(((other.place % count) + count) % count);
			// A place within a body's width of another hostile standing still is taken too.
			for (let place = 0; place < count; place++) {
				const point = placePoint(target, place, count, radius);
				if (
					dogs.some(
						(other) =>
							other !== dog &&
							(other.state === "bite" || other.state === "lurk") &&
							gap(other, point) < 0.9,
					)
				)
					taken.add(place);
			}
			dog.place = claimPlace(target, dog, taken, count, radius, dog.place);
			const slot = steer(dog, placePoint(target, dog.place, count, radius), [
				...dogs.flatMap((other) =>
					other === dog || !standingDog(other)
						? []
						: [{ x: other.x, y: other.y, clear: 0.95 }],
				),
				...company.flatMap((member) =>
					!standing(member)
						? []
						: [
								{
									x: member.x,
									y: member.y,
									// Its prey too, by as much as the place leaves: a place behind it is reached round it.
									clear: member === target ? radius - 0.1 : 0.95,
								},
							],
				),
			]);
			const left = gap(dog, slot);
			const step = Math.min(left, speed * dt);
			if (left > 1e-6) {
				dog.x += ((slot.x - dog.x) / left) * step;
				dog.y += ((slot.y - dog.y) / left) * step;
			}
			return;
		}
		dog.state = "bite";
		bite(dog, index, prey, target, clock, random, hour, events);
	});
	separate(dogs, company, dt, walkable);
	noteStalls(dogs, from, dt, clock, runPace);
	company.forEach((member, index) => {
		if (
			!standing(member) ||
			member.stance === "flee" ||
			clock < (memberNext[index] ?? 0)
		)
			return;
		const target = nearestDog(dogs, member, member.target);
		if (target === undefined) return;
		const dog = dogs[target] as Dog;
		memberNext[index] =
			clock + strikeInterval(member.weapon, fightPace(member.profile));
		const chance = hitChance(
			member.profile.stats.melee.level,
			reeling(dog, clock) ? 0 : dog.parry,
		);
		const roll = random();
		const hit = roll < chance;
		let slain = false;
		if (hit) {
			const { lost, out } = hurtHostile(
				dog,
				Math.round(
					strikeDamage(member.weapon, member.profile.stats.strength.level) *
						armForce(member.profile),
				),
				member.weapon,
				random,
				hour,
			);
			slain = out;
			dog.hitAt = clock;
			dog.threat ??= {};
			addThreat(dog.threat, index, lost);
			if (!dog.profile && onLegs(roll, chance, member.weapon))
				dog.legs = (dog.legs ?? 0) + lost;
		}
		if (slain) dog.state = "dead";
		events.push({ type: "strike", member: index, dog: target, hit, slain });
	});
	crews.forEach((crew, index) => {
		const first = dogs.find((dog) => crewOf(dog) === crew);
		if (first && !wasBroken[index] && broken(crew))
			events.push({ type: "broken", group: group(first) });
	});
	return events;
}

type Group = "dog" | "bandit";
const group = (dog: Dog): Group => (dog.kind === "bandit" ? "bandit" : "dog");
/** Who breaks together: a wandering band on its own, the scripted pack and raiders by kind. */
type Crew = Group | number;
const crewOf = (dog: Dog): Crew => dog.band ?? group(dog);
/** How far a hostile sees another of the other kind: a wanderer at its own noticing distance. */
const foeSight = (dog: Dog) => (dog.band === undefined ? sight : aggro(dog));

/** The nearest living hostile of the other group in sight, if any. */
function pickFoe(dog: Dog, dogs: Dog[]) {
	let best: number | undefined;
	dogs.forEach((other, index) => {
		if (
			group(other) === group(dog) ||
			other.state === "dead" ||
			other.state === "gone" ||
			other.state === "flee" ||
			gap(dog, other) > foeSight(dog)
		)
			return;
		if (best === undefined || gap(dog, other) < gap(dog, dogs[best] as Dog))
			best = index;
	});
	return best;
}

/** One hostile closing on, or striking, a hostile of the other group. */
function clash(
	dog: Dog,
	index: number,
	foe: Dog,
	target: number,
	clock: number,
	dt: number,
	random: () => number,
	hour: number,
	events: PackEvent[],
) {
	const distance = gap(dog, foe);
	dog.heading = Math.atan2(foe.x - dog.x, foe.y - dog.y);
	const near = reach(isWolf(dog) || isWolf(foe));
	if (distance > near) {
		if (resting(dog, clock)) return;
		dog.state = "chase";
		const speed = dog.kind === "bandit" ? banditSpeed : chaseSpeed;
		const step = Math.min(distance - near * 0.9, speed * dt);
		dog.x += ((foe.x - dog.x) / distance) * step;
		dog.y += ((foe.y - dog.y) / distance) * step;
		return;
	}
	dog.state = "bite";
	if (clock < dog.next) return;
	const weapon = dog.weapon ?? "bite";
	dog.next = clock + strikeInterval(weapon);
	dog.struckAt = clock;
	const chance = hitChance(dog.melee, reeling(foe, clock) ? 0 : foe.parry);
	const roll = random();
	const hit = roll < chance;
	const blow = hit
		? hurtHostile(
				foe,
				strikeDamage(weapon, strength(dog)),
				weapon,
				random,
				hour,
			)
		: { lost: 0, out: false };
	const { lost } = blow;
	if (hit) foe.hitAt = clock;
	if (hit && !foe.profile && onLegs(roll, chance, weapon))
		foe.legs = (foe.legs ?? 0) + lost;
	const slain = blow.out;
	if (slain) foe.state = "dead";
	events.push({ type: "clash", dog: index, foe: target, hit, slain, lost });
}

/** How fast a hostile is running, in metres a game second: fleeing, hunting, or not at all while it bites or lurks. */
export function runPace(dog: Dog) {
	if (dog.state === "flee") return fleePace(dog);
	if (dog.state !== "chase") return 0;
	return dog.kind === "bandit" ? banditSpeed : chaseSpeed;
}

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

/** A living dog within reach of a member: their `own` target while it is, otherwise the nearest. */
function nearestDog(dogs: readonly Dog[], member: MapPoint, own?: number) {
	const inReach = (dog: Dog | undefined) =>
		!!dog &&
		dog.state !== "dead" &&
		dog.state !== "gone" &&
		gap(dog, member) <= reach(isWolf(dog)) + 0.4;
	if (own !== undefined && inReach(dogs[own])) return own;
	let best: number | undefined;
	dogs.forEach((dog, index) => {
		if (
			dog.state === "dead" ||
			dog.state === "gone" ||
			gap(dog, member) > reach(isWolf(dog)) + 0.4
		)
			return;
		if (best === undefined || gap(dog, member) < gap(dogs[best] as Dog, member))
			best = index;
	});
	return best;
}
