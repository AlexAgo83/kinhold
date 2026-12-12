import type { Dog, Prey } from "./pack";
import {
	choose,
	circlePoint,
	circleSpeed,
	fadeThreat,
	places,
	reelTime,
	servingOrder,
	threatSwitch,
	waitPoint,
} from "./pack-aim";
import { aggro } from "./pack-roam";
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

/** A hostile still reeling from a blow: it does not parry. */
export const reeling = (dog: Dog, clock: number) =>
	clock - (dog.hitAt ?? Number.NEGATIVE_INFINITY) < reelTime;
/** A wolf striking or reeling takes one attacker at a time, not two (`places`). */
export const busy = (dog: Dog, clock: number) =>
	clock - Math.max(dog.hitAt ?? -1e9, dog.struckAt ?? -1e9) < reelTime;

/**
 * Gives each hostile its prey for this step, by the rules of docs/design/combat/targeting.md: one keeps a
 * standing prey within one and a half times its sight, turns to another by threat, and one without is given
 * the cheapest free member (`choose`), the longest waiting and then the nearest served first. A member takes one
 * hunter at a time. One with every member in sight taken waits (`waitSince`). A wanderer notices a member only
 * within its `aggro` distance for their gait, unless one of its band already hunts.
 */
export function aimHostiles(
	dogs: Dog[],
	company: Prey[],
	clock: number,
	dt: number,
) {
	const active = (dog: Dog) =>
		dog.kind !== "deer" &&
		dog.state !== "dead" &&
		dog.state !== "gone" &&
		dog.state !== "flee" &&
		!dog.caught;
	const alerted = (dog: Dog) =>
		dog.band === undefined ||
		dogs.some(
			(other) =>
				other.band === dog.band &&
				other.prey !== undefined &&
				standingDog(other),
		);
	const range = (dog: Dog, member: Prey) =>
		alerted(dog)
			? sight
			: aggro(dog, member.gait, member.profile.stats.stealth.level);
	const seen = (dog: Dog, prey: number) => {
		const member = company[prey];
		return (
			!!member && standing(member) && gap(dog, member) <= range(dog, member)
		);
	};
	// More hostiles in the fight than members standing: a member takes two hunters, so none stands idle.
	const outnumbering =
		dogs.filter(
			(dog) =>
				active(dog) &&
				company.some(
					(member) => standing(member) && gap(dog, member) <= sight * 1.5,
				),
		).length > company.filter(standing).length;
	const cap = () => places(false, false, outnumbering);
	const load = company.map(() => 0);
	const need: number[] = [];
	dogs.forEach((dog, index) => {
		if (!active(dog)) return;
		fadeThreat(dog.threat, dt);
		const member = dog.prey === undefined ? undefined : company[dog.prey];
		if (
			dog.prey !== undefined &&
			member &&
			standing(member) &&
			gap(dog, member) <= sight * 1.5
		) {
			// One reeling from a blow leaves its place free for a waiter to step into.
			if (!reeling(dog, clock)) load[dog.prey] = (load[dog.prey] ?? 0) + 1;
		} else {
			dog.prey = undefined;
			dog.place = undefined;
			need.push(index);
		}
	});
	for (const dog of dogs) {
		if (!active(dog) || dog.prey === undefined) continue;
		const to = threatSwitch(
			dog.prey,
			dog.threat,
			clock,
			dog.switched,
			(prey) => seen(dog, prey) && (load[prey] ?? 0) < cap(),
		);
		if (to === undefined) continue;
		load[dog.prey] = (load[dog.prey] ?? 1) - 1;
		load[to] = (load[to] ?? 0) + 1;
		dog.prey = to;
		dog.switched = clock;
		dog.place = undefined;
	}
	// One whose prey is out of reach turns on a member striking at it in reach, past the places cap: it need not move.
	dogs.forEach((dog, index) => {
		const prey = dog.prey === undefined ? undefined : company[dog.prey];
		if (!active(dog) || !prey || gap(dog, prey) <= reach(isWolf(dog))) return;
		const striker = company.findIndex(
			(member) =>
				member.target === index &&
				standing(member) &&
				member.stance !== "flee" &&
				gap(dog, member) <= reach(isWolf(dog)),
		);
		if (striker < 0 || dog.prey === undefined) return;
		load[dog.prey] = (load[dog.prey] ?? 1) - 1;
		load[striker] = (load[striker] ?? 0) + 1;
		dog.prey = striker;
		dog.switched = clock;
		dog.place = undefined;
	});
	const nearest = (index: number) =>
		Math.min(
			...company.map((member) =>
				standing(member)
					? gap(dogs[index] as Dog, member)
					: Number.POSITIVE_INFINITY,
			),
		);
	need.sort(servingOrder((index) => dogs[index]?.waitSince, nearest));
	for (const index of need) {
		const dog = dogs[index] as Dog;
		const prey = choose(
			dog,
			company.map((member, other) =>
				standing(member)
					? {
							x: member.x,
							y: member.y,
							load: load[other] ?? 0,
							cap: cap(),
							wound: 0,
							range: range(dog, member),
						}
					: undefined,
			),
		);
		if (prey === undefined) {
			const inSight = company.some((_, other) => seen(dog, other));
			dog.waitSince = inSight ? (dog.waitSince ?? clock) : undefined;
			continue;
		}
		dog.prey = prey;
		dog.waitSince = undefined;
		load[prey] = (load[prey] ?? 0) + 1;
	}
}

/**
 * A hostile waiting for a free place goes to the ring outside reach of the nearest member and circles it
 * facing them (clockwise or the other way by `turn`), ready to step into a place that frees.
 */
export function wait(dog: Dog, company: Prey[], dt: number, turn: 1 | -1 = 1) {
	const member = company.reduce<Prey | undefined>(
		(near, prey) =>
			standing(prey) && (!near || gap(dog, prey) < gap(dog, near))
				? prey
				: near,
		undefined,
	);
	if (!member) return;
	dog.heading = Math.atan2(member.x - dog.x, member.y - dog.y);
	const point = waitPoint(member, dog, reach(isWolf(dog)));
	const left = gap(dog, point);
	dog.state = "chase";
	dog.circling = left < 0.05;
	if (dog.circling) {
		const next = circlePoint(
			member,
			dog,
			reach(isWolf(dog)),
			circleSpeed * dt,
			turn,
		);
		dog.x = next.x;
		dog.y = next.y;
		return;
	}
	const step = Math.min(
		left,
		(dog.kind === "bandit" ? banditSpeed : chaseSpeed) * dt,
	);
	dog.x += ((point.x - dog.x) / left) * step;
	dog.y += ((point.y - dog.y) / left) * step;
}
