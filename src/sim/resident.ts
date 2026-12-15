import { canLight, finishLighting, fireWood, startLighting } from "./camp";
import { drawPart, strikeDamage, wound } from "./combat";
import { isDead } from "./field-character";
import { npcRaider } from "./npc";
import type { MapPoint } from "./point";
import { seededRandom } from "./random";
import {
	cookWork,
	dayWork,
	finish,
	live,
	shareSupplies,
} from "./resident-life";
import {
	alarm,
	barren,
	bedOf,
	biteEvery,
	biteStrength,
	type CampWork,
	caught,
	chilly,
	chillyAsleep,
	chunk,
	duskFrom,
	eatHours,
	farChunk,
	foodInHand,
	hourOf,
	isBedtime,
	lit,
	morning,
	pace,
	type Resident,
	type ResidentWorld,
	runFactor,
	standOf,
	startHunger,
	startRations,
	startWood,
	starving,
	walk,
	woodOf,
	workUntil,
} from "./resident-model";
import { holdToSwim, swimSpeed, swims } from "./swim";
import { raining } from "./weather";

export type {
	Plant,
	Resident,
	ResidentView,
	ResidentWorld,
} from "./resident-model";
export { herbHealing, lit, mealFood } from "./resident-model";

const secondsPerHour = 3600;

// A resident: someone nobody controls (docs/design/npc-life.md, step 1).
/** The first of a ring of spots round `anchor` that `fit` accepts, so the same ground gives the same place. */
export function residentSite(
	anchor: MapPoint,
	fit: (x: number, y: number) => boolean,
	size = 1,
): MapPoint | undefined {
	for (const radius of [14, 18, 24, 30])
		for (let step = 0; step < 8; step++) {
			const turn = (step * Math.PI) / 4 + 0.4;
			const at = {
				x: anchor.x + Math.cos(turn) * radius,
				y: anchor.y + Math.sin(turn) * radius,
			};
			// The fire, and every resident's bed, standing place and wood, must all be walkable.
			const spots = [at];
			for (let index = 0; index < size; index++)
				spots.push(bedOf(at, index), standOf(at, index), woodOf(at, index));
			if (spots.every((spot) => fit(spot.x, spot.y))) return at;
		}
	return undefined;
}

/**
 * A resident at `fireAt`, drawn from `seed`: rested or not, a little low or not, standing by its fire's place. `index`
 * is its place in the camp and `name` the catalog name it bears; the single resident of old is index 0, name 0.
 */
export function createResident(
	seed: number,
	fireAt: MapPoint,
	hours: number,
	index = 0,
	name = 0,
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
		x: standOf(fireAt, index).x,
		y: standOf(fireAt, index).y,
		heading: -Math.PI / 2,
		pack: { wood: startWood, berries: 0, herbs: 0, rations: startRations },
		fireAt,
		standAt: standOf(fireAt, index),
		bedAt: bedOf(fireAt, index),
		woodAt: woodOf(fireAt, index),
		profile,
		warmth: 70,
		doing: "idle",
		reason: "nothing lacking",
		clock: hours,
		name,
		index,
	};
}

/** One bite from whatever caught it: a part drawn from the clock, wounded by the rules of the pack's dogs. */
function bitten(r: Resident, at: number) {
	if (r.bitten !== undefined && at - r.bitten < biteEvery) return;
	const draw = seededRandom(r.seed * 31 + Math.floor(at * 100));
	const part = drawPart(draw(), "bite", draw());
	wound(r.profile, part, strikeDamage("bite", biteStrength), true, at);
	r.bitten = at;
}

/** Runs from the nearest hostile within `alarm` metres; whether there was one. A bite lands once caught. */
function flee(r: Resident, at: number, dt: number, world: ResidentWorld) {
	const hostile = world.threats(r, alarm);
	if (hostile.length === 0) return false;
	const away = (spot: MapPoint) => Math.hypot(spot.x - r.x, spot.y - r.y);
	const threat = hostile.reduce((best, spot) =>
		away(spot) < away(best) ? spot : best,
	);
	if (away(threat) <= caught) bitten(r, at);
	const dx = r.x - threat.x;
	const dy = r.y - threat.y;
	const back = Math.hypot(dx, dy) || 1;
	r.heading = Math.atan2(dx, dy);
	r.x += (dx / back) * pace * runFactor * dt;
	r.y += (dy / back) * pace * runFactor * dt;
	r.task = undefined;
	r.doing = "fleeing";
	r.reason = "wild animals close, running";
	return true;
}

/** It dies of what emptied it: an empty belly with nothing in it, or its wounds. It stays where it fell. */
export function die(r: Resident, at: number) {
	const { health, needs } = r.profile;
	r.dead = {
		at,
		cause: health.belly <= 0 && needs.hunger <= 0 ? "hunger" : "wounds",
		laid: false,
	};
	r.doing = "dead";
	r.reason = `dead of ${r.dead.cause === "hunger" ? "hunger" : "its wounds"}`;
	r.fire = undefined;
	r.lighting = undefined;
	r.task = undefined;
}

/**
 * One step of one resident. `lights` says whether it may start the camp's fire when it wants one: in a camp only one
 * resident does, so the others do not each burn their wood for the same fire.
 */
export function advance(
	r: Resident,
	at: number,
	dt: number,
	world: ResidentWorld,
	far: boolean,
	lights = true,
	camp?: CampWork,
) {
	// Near the company a resident that sets out in deep water covers no more than a swimmer, whatever it was
	// about. shortcut: out of sight it walks across, as its coarse steps do not follow the banks.
	const from = { x: r.x, y: r.y };
	const afloat = !far && swims(world.depth?.(from.x, from.y) ?? 0);
	act(r, at, dt, world, far, lights, camp);
	if (afloat)
		holdToSwim(r, from, swimSpeed({ kind: "person" }) * secondsPerHour, dt);
}

function act(
	r: Resident,
	at: number,
	dt: number,
	world: ResidentWorld,
	far: boolean,
	lights: boolean,
	camp?: CampWork,
) {
	const hour = hourOf(at);
	let burns = lit(r, at);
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
			// The fire it has just lit burns: it does not go and light another at once.
			burns = lit(r, at);
		}
	}
	// Danger comes first, near the company only: out of sight no hostile is followed.
	if (!far && flee(r, at, dt, world)) return;
	if (r.lighting) {
		r.doing = "lighting";
		r.reason = "lighting its fire";
		return;
	}
	// A job under way is finished before the next lack is looked at: they are all short.
	if (r.task) {
		if (at < r.task.until) return;
		finish(r, r.task, at, world, camp?.stock);
		r.task = undefined;
	}
	if (camp?.hunt?.active && camp.hunt.step()) return;
	if (camp) shareSupplies(r, camp);
	// Under a roof, a hut's person leaves the rain, or the cold when no fire can be lit, and comes out when it clears.
	const hearth = lights && canLight(r.pack.wood);
	if (
		r.roofed &&
		!isBedtime(hour) &&
		(raining(at) || (r.warmth < chilly && !burns && !hearth))
	) {
		r.doing = walk(r, r.bedAt, pace * dt) ? "idle" : "toBed";
		r.reason = raining(at)
			? "rain, going under its roof"
			: "cold, under its roof";
		if (r.doing === "idle") r.heading = Math.PI / 2;
		return;
	}
	// The most urgent lack wins: cold first, then an empty stomach, then sleep, then the day's work.
	const wants =
		!burns &&
		lights &&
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
	if (cookWork(r, at, dt, camp)) return;
	if (hour < workUntil && dayWork(r, at, dt, world, camp)) return;
	r.doing = "idle";
	r.reason = burns
		? "warm, by its fire"
		: n.fatigue > 60
			? "tired"
			: "nothing lacking";
	walk(r, r.standAt, pace * dt);
}

/**
 * Brings the resident up to `hours` on the game clock, in short steps so a long jump decides as a short one. Out of
 * sight it moves in the longer `farChunk` steps, with no walking to see. A dead resident stays where it fell.
 */
export function stepResident(
	resident: Resident,
	hours: number,
	world: ResidentWorld = barren,
	far = false,
) {
	const step = far ? farChunk : chunk;
	let steps = 0;
	while (resident.clock < hours && steps++ < 4000) {
		const dt = Math.min(step, hours - resident.clock);
		if (!resident.dead) {
			advance(resident, resident.clock, dt, world, far);
			if (isDead(resident.profile)) die(resident, resident.clock + dt);
		}
		resident.clock += dt;
	}
	resident.clock = Math.max(resident.clock, hours);
}
