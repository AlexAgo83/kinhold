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
import { HOURS_PER_DAY } from "./game-clock";
import type { MapPoint } from "./point";
import { seededRandom } from "./random";
import { raining } from "./weather";

// A resident: someone nobody controls, who keeps warm and sleeps by a fire (docs/design/npc-life.md, step 1, slice 1).
// Hunger is held where it starts (plain food, eating comes in slice 2) and nothing here saves: a load draws it again.
/** Wood the resident starts with: enough for many nights, as no one gathers yet. */
const startWood = 40;
/** Walking pace in metres per game hour (1.3 m/s). */
const pace = 4680;
/** The longest step of the loop, in game hours. */
const chunk = 0.02;
/** Night, when it sleeps: from this hour to the morning one. */
const bedtime = 21;
const morning = 6.5;
/** From this hour to the morning it wants a fire lit. */
const duskFrom = 18;
/** Below this warmth it wants a fire; asleep it wakes for one below the second number. */
const chilly = 45;
const chillyAsleep = 60;
/** Warmth gained an hour by a lit fire, and lost an hour off it at night, or gained by day. */
const fireGain = 25;
const nightLoss = 12;
const rainLoss = 4;
const dayGain = 4;
/** Fatigue gained an hour awake and lost asleep. */
const tiring = 5;
const resting = 14;
/** Metres: how close counts as arrived. */
const near = 0.15;

/** What it is doing, with the short reason that put it there. */
type Doing = "idle" | "toFire" | "lighting" | "toBed" | "sleeping";

export type Resident = {
	seed: number;
	x: number;
	y: number;
	heading: number;
	wood: number;
	fire?: Fire;
	lighting?: Lighting;
	/** Where the fire goes, where it stands to light it, and where it sleeps. */
	fireAt: MapPoint;
	standAt: MapPoint;
	bedAt: MapPoint;
	needs: { hunger: number; fatigue: number; morale: number; warmth: number };
	doing: Doing;
	reason: string;
	/** Game hours (on the clock) this state is brought up to. */
	clock: number;
};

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
			// The fire, the bed and the standing place must all be walkable.
			const spots = [
				at,
				{ x: at.x - 1.8, y: at.y + 0.6 },
				{ x: at.x + 1, y: at.y },
			];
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
	return {
		seed,
		x: fireAt.x + 1,
		y: fireAt.y,
		heading: -Math.PI / 2,
		wood: startWood,
		fireAt,
		standAt: { x: fireAt.x + 1, y: fireAt.y },
		bedAt: { x: fireAt.x - 1.8, y: fireAt.y + 0.6 },
		needs: {
			hunger: 20,
			fatigue: 10 + Math.floor(draw() * 20),
			morale: 50 + Math.floor(draw() * 20),
			warmth: 70,
		},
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
	needs: Resident["needs"];
	seed: number;
};

const clamp = (value: number) => Math.max(0, Math.min(100, value));
const hourOf = (hours: number) =>
	((hours % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
const isNight = (hour: number) => hour >= bedtime || hour < morning;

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

function advance(r: Resident, at: number, dt: number) {
	const hour = hourOf(at);
	const burns = lit(r, at);
	const asleep = r.doing === "sleeping";
	const by = warmedBy(r.fire, r, at);
	// Needs first: warmth, fatigue, morale. Hunger stays where it is.
	const n = r.needs;
	if (by) {
		n.warmth = clamp(n.warmth + fireGain * dt);
		const comfort = fireComfort(dt);
		n.fatigue = clamp(n.fatigue - comfort.fatigue);
		n.morale = clamp(n.morale + comfort.morale);
	} else if (isNight(hour) || hour >= duskFrom) {
		n.warmth = clamp(
			n.warmth - (nightLoss + (raining(at) ? rainLoss : 0)) * dt,
		);
		n.morale = clamp(n.morale - 0.5 * dt);
	} else {
		n.warmth = clamp(n.warmth + (dayGain - (raining(at) ? 3 : 0)) * dt);
	}
	n.fatigue = clamp(n.fatigue + (asleep ? -resting : tiring) * dt);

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
	// The most urgent lack wins: cold first, then sleep.
	const wants =
		!burns &&
		canLight(r.wood) &&
		(asleep
			? n.warmth < chillyAsleep
			: n.warmth < chilly || hour >= duskFrom || hour < morning);
	if (wants) {
		r.doing = "toFire";
		r.reason = n.warmth < chilly ? "cold, no fire" : "night is coming, no fire";
		if (walk(r, r.standAt, pace * dt)) {
			r.heading = -Math.PI / 2;
			r.wood -= fireWood;
			r.lighting = startLighting(r.fireAt, at);
			r.doing = "lighting";
			r.reason = "lighting its fire";
		}
		return;
	}
	if (isNight(hour)) {
		r.doing = walk(r, r.bedAt, pace * dt) ? "sleeping" : "toBed";
		r.reason =
			r.doing === "sleeping" ? "night, by its fire" : "night, going to bed";
		if (r.doing === "sleeping") r.heading = Math.PI / 2;
		return;
	}
	r.doing = "idle";
	r.reason = burns
		? "warm, by its fire"
		: n.fatigue > 60
			? "tired"
			: "nothing lacking";
	if (burns || hour >= duskFrom) walk(r, r.standAt, pace * dt);
}

/** Brings the resident up to `hours` on the game clock, in short steps so a long jump decides as a short one. */
export function stepResident(resident: Resident, hours: number) {
	let steps = 0;
	while (resident.clock < hours && steps++ < 2000) {
		const dt = Math.min(chunk, hours - resident.clock);
		advance(resident, resident.clock, dt);
		resident.clock += dt;
	}
	resident.clock = Math.max(resident.clock, hours);
}
