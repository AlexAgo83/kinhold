import { slotTurn } from "./bodies";
import {
	drawPart,
	fightPace,
	hitChance,
	isDown,
	type Stance,
	strikeDamage,
	strikeInterval,
	type Weapon,
	wound,
} from "./combat";
import { type BodyPart, type FieldProfile, isDead } from "./field-character";
import type { Gait } from "./field-orders";
import { fleePace, onLegs } from "./pack-flight";
import { aggro, roam } from "./pack-roam";
import { separate } from "./pack-spacing";
import { noteStalls } from "./pack-stall";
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
	/** Picks the raider's look. */
	seed?: number;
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

/** A band of raiders: two or three men, one of them with a sword, spread around a point. */
export const bandits = (centre: MapPoint, day: number, count = 3): Dog[] =>
	Array.from({ length: count }, (_, index) => ({
		x: centre.x + (index - (count - 1) / 2) * 2.4,
		y: centre.y + (index % 2) * 1.8,
		heading: 0,
		health: 100,
		maxHealth: 100,
		melee: 7,
		parry: 4,
		state: "lurk",
		next: 0,
		prey: undefined,
		kind: "bandit",
		weapon: index === 0 ? "sword" : "knife",
		seed: 8000 + day * 10 + index,
	}));

/** Seconds a man covers at a run, against a dog's gallop. */
const banditSpeed = 4.2;
const sight = 22;
/**
 * How close a hostile closes before it bites or swings, centre to centre: a man's arm length past two men's
 * bodies, or a wolf's head (`bodies`) just touching what it bites, and as far again against a wolf.
 */
/** How far a blow reaches, in metres: a bite is a little longer than a swing. */
export const reach = (wolf: boolean) => (wolf ? 2.1 : 1.8);
const isWolf = (dog: Dog) => dog.kind !== "bandit";
const chaseSpeed = 5.2;
/** A dog that has run this far is gone for the night. */
const vanish = 45;
const fleeFraction = 0.3;
const packBreaks = 2;

/** A pack still on the field: some dog not yet dead or gone. */
export const packActive = (dogs: readonly Dog[]) =>
	dogs.some(({ state }) => state !== "gone" && state !== "dead");

const standing = (prey: Prey) => !prey.down && !isDead(prey.profile);
const standingDog = (dog: Dog) => dog.state === "chase" || dog.state === "bite";
const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a.x - b.x, a.y - b.y);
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
		const prey = pickPrey(dog, company, dogs);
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
			clash(dog, index, dogs[foe] as Dog, foe, clock, dt, random, events);
			return;
		}
		dog.foe = undefined;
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
			// Each hunter of one member runs for its own place on a ring around them, not the same point.
			const rank =
				dogs
					.slice(0, index)
					.filter((other) => other.prey === prey && standingDog(other)).length +
				(dog.detour ?? 0);
			const bearing =
				Math.atan2(dog.x - target.x, dog.y - target.y) + slotTurn(rank);
			const slot = {
				x: target.x + Math.sin(bearing) * reach(isWolf(dog)) * 0.9,
				y: target.y + Math.cos(bearing) * reach(isWolf(dog)) * 0.9,
			};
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
		const target = nearestDog(dogs, member);
		if (target === undefined) return;
		const dog = dogs[target] as Dog;
		memberNext[index] =
			clock + strikeInterval(member.weapon, fightPace(member.profile));
		const chance = hitChance(member.profile.stats.melee.level, dog.parry);
		const roll = random();
		const hit = roll < chance;
		if (hit) {
			const lost = strikeDamage(
				member.weapon,
				member.profile.stats.strength.level,
			);
			dog.health -= lost;
			if (onLegs(roll, chance, member.weapon))
				dog.legs = (dog.legs ?? 0) + lost;
		}
		const slain = dog.health <= 0;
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
	const chance = hitChance(dog.melee, foe.parry);
	const roll = random();
	const hit = roll < chance;
	const lost = hit ? strikeDamage(weapon, 10) : 0;
	foe.health -= lost;
	if (hit && onLegs(roll, chance, weapon)) foe.legs = (foe.legs ?? 0) + lost;
	const slain = foe.health <= 0;
	if (slain) foe.state = "dead";
	events.push({ type: "clash", dog: index, foe: target, hit, slain, lost });
}

/** How fast a hostile is running, in metres a game second: fleeing, hunting, or not at all while it bites or lurks. */
export function runPace(dog: Dog) {
	if (dog.state === "flee") return fleePace(dog);
	if (dog.state !== "chase") return 0;
	return dog.kind === "bandit" ? banditSpeed : chaseSpeed;
}

/**
 * The standing member nearest a dog and in sight: its current prey while that one stands, the nearest otherwise.
 * A wanderer notices one only within its `aggro` distance for their gait, unless one of its band already hunts.
 */
function pickPrey(dog: Dog, company: Prey[], dogs: readonly Dog[]) {
	const current = dog.prey === undefined ? undefined : company[dog.prey];
	if (current && standing(current) && gap(dog, current) <= sight * 1.5)
		return dog.prey;
	const alerted =
		dog.band === undefined ||
		dogs.some(
			(other) =>
				other.band === dog.band &&
				other.prey !== undefined &&
				standingDog(other),
		);
	let best: number | undefined;
	company.forEach((member, index) => {
		const range = alerted ? sight : aggro(dog, member.gait);
		if (!standing(member) || gap(dog, member) > range) return;
		if (
			best === undefined ||
			gap(dog, member) < gap(dog, company[best] as Prey)
		)
			best = index;
	});
	return best;
}

/** Which way a member at `at` faces in a fight: toward the hostile they strike (the nearest in reach), if any. */
export function strikeHeading(dogs: readonly Dog[], at: MapPoint) {
	const target = nearestDog(dogs, at);
	const dog = target === undefined ? undefined : dogs[target];
	return dog && Math.atan2(dog.x - at.x, dog.y - at.y);
}

/** A living dog within reach of a member, the nearest first. */
function nearestDog(dogs: readonly Dog[], member: MapPoint) {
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

/** A hostile in reach of a member bites or swings at them, on its own cadence. */
function bite(
	dog: Dog,
	index: number,
	prey: number,
	target: Prey,
	clock: number,
	random: () => number,
	hour: number,
	events: PackEvent[],
) {
	if (clock < dog.next) return;
	const weapon = dog.weapon ?? "bite";
	dog.next = clock + strikeInterval(weapon);
	const holding = target.stance === "hold";
	const parry = target.profile.stats.parry.level;
	if (random() >= hitChance(dog.melee, parry, holding)) {
		events.push({ type: "bite", dog: index, member: prey, hit: false });
		return;
	}
	const part = drawPart(random(), weapon, random());
	const damage = Math.max(
		0,
		strikeDamage(weapon, 10) - (target.armor?.[part] ?? 0),
	);
	if (damage === 0) {
		events.push({
			type: "bite",
			dog: index,
			member: prey,
			hit: true,
			part,
			lost: 0,
			absorbed: true,
		});
		return;
	}
	const hit = wound(target.profile, part, damage, true, hour);
	target.down = target.down || isDown(target.profile, hit.lost);
	events.push({
		type: "bite",
		dog: index,
		member: prey,
		hit: true,
		part: hit.part,
		lost: hit.lost,
		bleeding: hit.bleeding,
		down: target.down,
		dead: hit.dead,
	});
}
