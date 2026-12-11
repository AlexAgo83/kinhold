import {
	burning,
	canLight,
	type Fire,
	finishLighting,
	fireComfort,
	fireWood,
	type Lighting,
	startLighting,
	warmedBy,
} from "./camp";
import { bleed } from "./combat";
import {
	type FieldProfile,
	isDead,
	isNight as isDeepNight,
	maximumCondition,
	passNeeds,
	useSupply,
	worstWound,
} from "./field-character";
import { HOURS_PER_DAY } from "./game-clock";
import { npcRaider } from "./npc";
import type { MapPoint } from "./point";
import { seededRandom } from "./random";
import { raining } from "./weather";

// A resident: someone nobody controls, who keeps warm, fed and rested by its own fire (docs/design/npc-life.md, step 1).
// Slice 1 gave it the fire and the bed, slice 2 gives it food, wood, herbs and the healing of its wounds. It hunts
// nothing and fights nothing yet, and nothing here saves: a load draws it again from its seed.
/** Wood the resident starts with: enough for the first night and the day after. */
const startWood = 8;
/** It gathers wood when it has less than this by day, and brings back this many pieces a trip. */
const woodLow = 14;
const woodTrip = 6;
/** Game hours to gather a piece of wood, to pick a plant, to cook a ration and to eat. */
const woodHours = 0.1;
const pickHours = 0.15;
const cookHours = 0.25;
const eatHours = 0.2;
/** Plain food it starts with, in rations; hunger starts a little under sated. */
const startRations = 2;
const startHunger = 70;
/** What a handful of berries, a raw ration and a cooked one give back: the values of `content/field-inventory.ts`. */
export const mealFood = { berries: 8, ration: 30, hotMeal: 45 };
/** Hours of healing a handful of herbs takes off a wound: the value of `herbs` in `content/field-inventory.ts`. */
export const herbHealing = 8;
/** It eats when hunger is under the first number, and up to the second; under the third it eats even at night. */
const hungry = 55;
const sated = 70;
const starving = 30;
/** It forages when its food in hand, counted in hunger points, is under this. */
const foodLow = 40;
/** How far from its fire it goes to pick, in metres. */
const forageReach = 70;
/** Walking pace in metres per game hour (1.3 m/s). */
const pace = 4680;
/** The longest step of the loop, in game hours. */
const chunk = 0.02;
/** Night, when it sleeps: from this hour to the morning one. */
const bedtime = 21;
const morning = 6.5;
/** From this hour to the morning it wants a fire lit; by day its tasks stop an hour before. */
const duskFrom = 18;
const workUntil = 17;
/** Below this warmth it wants a fire; asleep it wakes for one below the second number. */
const chilly = 45;
const chillyAsleep = 60;
/** Warmth gained an hour by a lit fire, and lost an hour off it at night, or gained by day. */
const fireGain = 25;
const nightLoss = 12;
const rainLoss = 4;
const dayGain = 4;
/** Extra healing a wound gets an hour while it rests or sits by a fire, in hours of its time left. */
const restHealing = 0.5;
/** Metres: how close counts as arrived. */
const near = 0.15;

/** A plant that bears fruit: where it is, and what it gives. */
export type Plant = { id: string; at: MapPoint; kind: "berries" | "herbs" };

/** What the resident asks of the world around it: the ripe plants near a point, and picking one clean. */
export type ResidentWorld = {
	ripe(from: MapPoint, reach: number, hours: number): Plant[];
	/** Picks the plant clean at `hours`; how many handfuls it gave. */
	pick(id: string, hours: number): number;
};

/** A world with nothing to pick. */
export const barren: ResidentWorld = { ripe: () => [], pick: () => 0 };

/** What it is doing, with the short reason that put it there. */
type Doing =
	| "idle"
	| "toFire"
	| "lighting"
	| "toBed"
	| "sleeping"
	| "eating"
	| "cooking"
	| "foraging"
	| "gathering"
	| "treating";

/** A job that takes a while where it stands, and ends at `until`. */
type Task = {
	kind: "wood" | "forage" | "cook" | "eat" | "treat";
	until: number;
	plant?: Plant;
};

export type Resident = {
	seed: number;
	x: number;
	y: number;
	heading: number;
	/** What it carries: wood, berries and herbs picked, rations not yet eaten. */
	pack: { wood: number; berries: number; herbs: number; rations: number };
	fire?: Fire;
	lighting?: Lighting;
	task?: Task;
	/** Where the fire goes, where it stands to light it, where it sleeps, and where it gathers wood. */
	fireAt: MapPoint;
	standAt: MapPoint;
	bedAt: MapPoint;
	woodAt: MapPoint;
	/** Its body and its needs are a member's (`FieldProfile`); only warmth is its own. */
	profile: FieldProfile;
	warmth: number;
	doing: Doing;
	reason: string;
	/** Game hours (on the clock) this state is brought up to. */
	clock: number;
};

/** Where its bed, its standing place and its wood lie from the fire. */
const bedOf = (at: MapPoint) => ({ x: at.x - 1.8, y: at.y + 0.6 });
const standOf = (at: MapPoint) => ({ x: at.x + 1, y: at.y });
const woodOf = (at: MapPoint) => ({ x: at.x + 5, y: at.y - 7 });

/** The first of a ring of spots round `anchor` that `fit` accepts, so the same ground gives the same place. */
export function residentSite(
	anchor: MapPoint,
	fit: (x: number, y: number) => boolean,
): MapPoint | undefined {
	for (const radius of [14, 18, 24, 30])
		for (let step = 0; step < 8; step++) {
			const turn = (step * Math.PI) / 4 + 0.4;
			const at = {
				x: anchor.x + Math.cos(turn) * radius,
				y: anchor.y + Math.sin(turn) * radius,
			};
			// The fire, the bed, the standing place and the wood must all be walkable.
			const spots = [at, bedOf(at), standOf(at), woodOf(at)];
			if (spots.every((spot) => fit(spot.x, spot.y))) return at;
		}
	return undefined;
}

/** A resident at `fireAt`, drawn from `seed`: rested or not, a little low or not, standing by its fire's place. */
export function createResident(
	seed: number,
	fireAt: MapPoint,
	hours: number,
): Resident {
	const draw = seededRandom(seed);
	const profile = npcRaider(seed, 1).profile;
	profile.needs = {
		hunger: startHunger,
		fatigue: 10 + Math.floor(draw() * 20),
		morale: 50 + Math.floor(draw() * 20),
	};
	return {
		seed,
		x: fireAt.x + 1,
		y: fireAt.y,
		heading: -Math.PI / 2,
		pack: { wood: startWood, berries: 0, herbs: 0, rations: startRations },
		fireAt,
		standAt: standOf(fireAt),
		bedAt: bedOf(fireAt),
		woodAt: woodOf(fireAt),
		profile,
		warmth: 70,
		doing: "idle",
		reason: "nothing lacking",
		clock: hours,
	};
}

/** What the world shows of a resident: where it is, what it does, and its fire. */
export type ResidentView = {
	x: number;
	y: number;
	heading: number;
	pose: "idle" | "walk" | "work" | "sit" | "lie";
	fire: MapPoint;
	lit: boolean;
	bed: MapPoint;
	doing: Doing;
	reason: string;
	needs: Resident["profile"]["needs"] & { warmth: number };
	pack: Resident["pack"];
	hurt: boolean;
	seed: number;
};

const clamp = (value: number) => Math.max(0, Math.min(maximumCondition, value));
const hourOf = (hours: number) =>
	((hours % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
const isBedtime = (hour: number) => hour >= bedtime || hour < morning;

/** Whether its fire burns at `hours`. */
export const lit = (resident: Resident, hours: number) =>
	resident.fire !== undefined && burning(resident.fire, hours);

/** Moves it toward a point by up to `metres`, facing it; whether it is there. */
function walk(resident: Resident, to: MapPoint, metres: number) {
	const dx = to.x - resident.x;
	const dy = to.y - resident.y;
	const away = Math.hypot(dx, dy);
	if (away <= near) return true;
	resident.heading = Math.atan2(dx, dy);
	const along = Math.min(away, metres);
	resident.x += (dx / away) * along;
	resident.y += (dy / away) * along;
	return away - along <= near;
}

/** The food it carries, counted in hunger points. */
const foodInHand = ({ pack }: Resident) =>
	pack.berries * mealFood.berries + pack.rations * mealFood.ration;

const woundOpen = (r: Resident, at: number) =>
	worstWound(r.profile, at) !== undefined;

/** Lets the body, the warmth and the wounds move over `dt` hours: needs the same as a member's, healing a little faster at rest. */
function live(r: Resident, at: number, dt: number) {
	const hour = hourOf(at);
	const asleep = r.doing === "sleeping";
	const by = warmedBy(r.fire, r, at);
	const p = r.profile;
	if (by) r.warmth = clamp(r.warmth + fireGain * dt);
	else if (isBedtime(hour) || hour >= duskFrom)
		r.warmth = clamp(
			r.warmth - (nightLoss + (raining(at) ? rainLoss : 0)) * dt,
		);
	else r.warmth = clamp(r.warmth + (dayGain - (raining(at) ? 3 : 0)) * dt);
	const hungerBefore = p.needs.hunger;
	passNeeds(p, dt, {
		rest: asleep ? "lie" : undefined,
		night: isDeepNight(hour),
	});
	if (by) {
		const comfort = fireComfort(dt);
		p.needs.fatigue = clamp(p.needs.fatigue - comfort.fatigue);
		p.needs.morale = clamp(p.needs.morale + comfort.morale);
	}
	bleed(p, dt);
	// A wound heals with the clock, faster asleep or by a fire; with an empty stomach it does not heal at all.
	const nothingLeft = hungerBefore <= 0 && p.needs.hunger <= 0;
	for (const wound of p.wounds)
		if (wound.healsAt > at)
			wound.healsAt += nothingLeft ? dt : asleep || by ? -restHealing * dt : 0;
}

/** What a finished task brings. */
function finish(r: Resident, task: Task, at: number, world: ResidentWorld) {
	const p = r.profile;
	switch (task.kind) {
		case "wood":
			r.pack.wood += woodTrip;
			break;
		case "forage": {
			const handfuls = task.plant ? world.pick(task.plant.id, at) : 0;
			if (task.plant?.kind === "herbs") r.pack.herbs += handfuls;
			else r.pack.berries += handfuls;
			break;
		}
		case "cook":
			r.pack.rations -= 1;
			p.needs.hunger = clamp(p.needs.hunger + mealFood.hotMeal);
			break;
		case "eat":
			if (r.pack.berries > 0)
				while (r.pack.berries > 0 && p.needs.hunger < sated) {
					r.pack.berries -= 1;
					p.needs.hunger = clamp(p.needs.hunger + mealFood.berries);
				}
			else if (r.pack.rations > 0) {
				r.pack.rations -= 1;
				p.needs.hunger = clamp(p.needs.hunger + mealFood.ration);
			}
			break;
		case "treat":
			if (r.pack.herbs > 0) {
				r.pack.herbs -= 1;
				useSupply(p, "treat", at, herbHealing);
			}
			break;
	}
}

const nearest = (r: Resident, plants: Plant[]) =>
	plants.reduce<Plant | undefined>(
		(best, plant) =>
			!best ||
			Math.hypot(plant.at.x - r.x, plant.at.y - r.y) <
				Math.hypot(best.at.x - r.x, best.at.y - r.y)
				? plant
				: best,
		undefined,
	);

/** Starts a task where it stands, or walks toward `to` first; whether it is under way. */
function work(
	r: Resident,
	to: MapPoint,
	metres: number,
	at: number,
	doing: Doing,
	reason: string,
	task: Omit<Task, "until">,
	hours: number,
) {
	r.doing = doing;
	r.reason = reason;
	if (walk(r, to, metres)) r.task = { ...task, until: at + hours };
}

/** What it does by day with a free hand: eat, treat a wound, forage, gather wood. Whether it found something to do. */
function dayWork(r: Resident, at: number, dt: number, world: ResidentWorld) {
	const p = r.profile;
	const burns = lit(r, at);
	const step = pace * dt;
	if (p.needs.hunger < hungry && foodInHand(r) > 0) {
		if (r.pack.berries === 0 && burns) {
			work(
				r,
				r.standAt,
				step,
				at,
				"cooking",
				"hungry, cooking a ration at its fire",
				{ kind: "cook" },
				cookHours,
			);
		} else {
			r.doing = "eating";
			r.reason =
				r.pack.berries > 0
					? "hungry, eating berries"
					: "hungry, eating a ration";
			r.task = { kind: "eat", until: at + eatHours };
		}
		return true;
	}
	if (woundOpen(r, at) && r.pack.herbs > 0) {
		r.doing = "treating";
		r.reason = "wounded, treating it with herbs";
		r.task = { kind: "treat", until: at + eatHours };
		return true;
	}
	const wanted: Plant["kind"] | undefined =
		woundOpen(r, at) && r.pack.herbs === 0
			? "herbs"
			: foodInHand(r) < foodLow
				? "berries"
				: undefined;
	if (wanted) {
		const plant = nearest(
			r,
			world
				.ripe(r.fireAt, forageReach, at)
				.filter(({ kind }) => kind === wanted),
		);
		if (plant) {
			work(
				r,
				plant.at,
				step,
				at,
				"foraging",
				wanted === "herbs"
					? "wounded, looking for herbs"
					: "food running low, foraging",
				{ kind: "forage", plant },
				pickHours,
			);
			return true;
		}
	}
	if (r.pack.wood < woodLow) {
		work(
			r,
			r.woodAt,
			step,
			at,
			"gathering",
			"wood running low, gathering",
			{ kind: "wood" },
			woodHours * woodTrip,
		);
		return true;
	}
	return false;
}

function advance(r: Resident, at: number, dt: number, world: ResidentWorld) {
	const hour = hourOf(at);
	const burns = lit(r, at);
	const asleep = r.doing === "sleeping";
	const n = r.profile.needs;
	live(r, at, dt);

	// A try at lighting ends.
	if (r.lighting) {
		const result = finishLighting(r.lighting, at);
		if (result === "failed") {
			r.lighting = undefined;
			r.reason = "the rain put the fire out; trying again";
		} else if (result !== "lighting") {
			r.fire = result;
			r.lighting = undefined;
		}
	}
	if (r.lighting) {
		r.doing = "lighting";
		r.reason = "lighting its fire";
		return;
	}
	// A job under way is finished before the next lack is looked at: they are all short.
	if (r.task) {
		if (at < r.task.until) return;
		finish(r, r.task, at, world);
		r.task = undefined;
	}
	// The most urgent lack wins: cold first, then an empty stomach, then sleep, then the day's work.
	const wants =
		!burns &&
		canLight(r.pack.wood) &&
		(asleep
			? r.warmth < chillyAsleep
			: r.warmth < chilly || hour >= duskFrom || hour < morning);
	if (wants) {
		r.doing = "toFire";
		r.reason = r.warmth < chilly ? "cold, no fire" : "night is coming, no fire";
		if (walk(r, r.standAt, pace * dt)) {
			r.heading = -Math.PI / 2;
			r.pack.wood -= fireWood;
			r.lighting = startLighting(r.fireAt, at);
			r.doing = "lighting";
			r.reason = "lighting its fire";
		}
		return;
	}
	if (n.hunger < starving && foodInHand(r) > 0) {
		r.doing = "eating";
		r.reason = "starving, eating at once";
		r.task = { kind: "eat", until: at + eatHours };
		return;
	}
	if (isBedtime(hour)) {
		r.doing = walk(r, r.bedAt, pace * dt) ? "sleeping" : "toBed";
		r.reason =
			r.doing === "sleeping" ? "night, by its fire" : "night, going to bed";
		if (r.doing === "sleeping") r.heading = Math.PI / 2;
		return;
	}
	if (hour < workUntil && dayWork(r, at, dt, world)) return;
	r.doing = "idle";
	r.reason = burns
		? "warm, by its fire"
		: n.fatigue > 60
			? "tired"
			: "nothing lacking";
	walk(r, r.standAt, pace * dt);
}

/**
 * Brings the resident up to `hours` on the game clock, in short steps so a long jump decides as a short one.
 * A dead resident stays where it fell (slice 3 gives its death a meaning).
 */
export function stepResident(
	resident: Resident,
	hours: number,
	world: ResidentWorld = barren,
) {
	let steps = 0;
	while (resident.clock < hours && steps++ < 2000) {
		const dt = Math.min(chunk, hours - resident.clock);
		if (isDead(resident.profile)) resident.reason = "dead";
		else advance(resident, resident.clock, dt, world);
		resident.clock += dt;
	}
	resident.clock = Math.max(resident.clock, hours);
}
