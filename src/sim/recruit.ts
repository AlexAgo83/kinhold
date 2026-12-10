import type { Dog, Prey } from "./pack";
import { gap } from "./pack-rules";

// See docs/design/combat/recruit.md.
/** Metres from a standing member within which a broken raider is cornered. */
const cornered = 3;
/** A raider accepts to join only under this morale. */
const acceptBelow = 40;
/** A company with a standing member under this morale is broken itself: no one joins it. */
const brokenBelow = 15;
/** The most members a company holds. */
const rosterLimit = 6;
/** A recruit's loyalty when it joins, and how many points an hour it drifts toward its morale. */
const firstLoyalty = 20;
const loyaltyPerHour = 1;
/** A recruit under this loyalty and this morale refuses orders. */
const heedLoyalty = 15;
const heedMorale = 30;
/** How near a spared raider keeps to the company, and how fast it walks after it, in metres and metres a second. */
const trailGap = 2.5;
const trailPace = 1.3;
const names = ["Bran", "Odo", "Garr", "Hask", "Leof", "Tam", "Wulf", "Ceol"];

const standing = (member: Prey) => !member.down;

/** Whether a member heeds an order: one who started with the company always; a recruit unless low in both. */
export const heeds = (loyalty: number | undefined, morale: number) =>
	loyalty === undefined || loyalty >= heedLoyalty || morale >= heedMorale;

/**
 * A spared raider waits on its answer near the company: it walks after the nearest standing member and stands once
 * close. shortcut: it walks straight, through water too; route it like a member if it ever trails far.
 */
export function trail(dog: Dog, company: readonly Prey[], dt: number) {
	dog.state = "roam";
	const near = company
		.filter(standing)
		.reduce<Prey | undefined>(
			(best, member) =>
				!best || gap(dog, member) < gap(dog, best) ? member : best,
			undefined,
		);
	const far = near ? gap(dog, near) - trailGap : 0;
	if (!near || far <= 0) return;
	const dx = near.x - dog.x;
	const dy = near.y - dog.y;
	const length = Math.hypot(dx, dy) || 1;
	const step = Math.min(far, trailPace * dt);
	dog.x += (dx / length) * step;
	dog.y += (dy / length) * step;
	dog.heading = Math.atan2(dx, dy);
}

/** Whether a raider is beaten: broken and fleeing, a standing member within reach of it, and not spared yet. */
export const beaten = (dog: Dog, company: readonly Prey[]) =>
	dog.kind === "bandit" &&
	dog.profile !== undefined &&
	!dog.spared &&
	!dog.refused &&
	(dog.state === "flee" || dog.caught === true) &&
	company.some((member) => standing(member) && gap(dog, member) <= cornered);

/** Spares a beaten raider: it stops fighting and stands. */
export function spare(dog: Dog) {
	dog.spared = true;
	// Out of the fight as a fleeing hostile is: no hostile of the other kind picks it as a foe.
	dog.state = "flee";
	dog.caught = false;
	dog.prey = undefined;
	dog.foe = undefined;
}

/**
 * What a spared raider answers when asked to join: it accepts when shaken, the company is not broken and the
 * roster has room; otherwise it refuses and flees, and is never asked again.
 */
export function offer(
	dog: Dog,
	company: readonly Prey[],
): "accept" | "refuse" | "full" {
	if (company.length >= rosterLimit) return "full";
	const shaken = (dog.profile?.needs.morale ?? 100) < acceptBelow;
	const broken = company.some(
		(member) => standing(member) && member.profile.needs.morale < brokenBelow,
	);
	if (shaken && !broken) return "accept";
	dog.spared = false;
	dog.refused = true;
	dog.state = "flee";
	return "refuse";
}

/** The plain name a recruit takes, drawn from its seed. */
export const recruitName = (seed: number) =>
	names[Math.abs(Math.trunc(seed)) % names.length] as string;

/** A recruit's loyalty: it starts low, then drifts toward its morale as game hours pass. */
export function loyalty(
	current: number | undefined,
	morale: number,
	hours: number,
) {
	const now = current ?? firstLoyalty;
	const step = Math.min(Math.abs(morale - now), hours * loyaltyPerHour);
	return now + Math.sign(morale - now) * step;
}
