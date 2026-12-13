import { boltDistance, isDeer, noticeDistance, stepDeer } from "./deer";
import type { Dog, Prey } from "./pack";
import { gap, reach } from "./pack-rules";
import { strikeMember } from "./pack-strike";
import type { MapPoint } from "./point";
import { seededRandom } from "./random";
import { pace, type Resident, runFactor, walk } from "./resident-model";
import { holdToSwim, swimSpeed, swims } from "./swim";

export const huntReach = 100;
export const foodPerResident = 1;
export const deerRations = 8;
export const secondHunterAfter = 0.04;
export const huntTime = 0.1;
export const retryAfter = 1;

const secondsPerHour = 3600;
const huntTick = 0.5;
const strikeReach = reach(true) + 0.4;
const approachReach = strikeReach - 0.1;
const sneakPace = 0.55;

export type HuntingGround = {
	animals(): readonly Dog[];
	wind(hours: number): number;
	walkable?(x: number, y: number): boolean;
	/** Water depth over the ground, in metres: hunter and deer swim in deep water, and no blow is struck there. */
	depth?(x: number, y: number): number;
	died?(index: number, deer: Dog, hours: number): void;
	/** Takes a carcass from the shared world. False if its meat has already been claimed. */
	take?(index: number): boolean;
};

export type HuntTrip = {
	target: number;
	band?: number;
	started: number;
	ticks: number;
	nextStrike: number;
	phase: "stalk" | "follow" | "return";
	rations: number;
};

export type HuntEvent =
	| { kind: "huntEscaped"; name: number }
	| { kind: "huntReturned"; name: number; rations: number };

export const quarry = (animals: readonly Dog[], trip: HuntTrip) => {
	const deer = animals[trip.target];
	return deer && isDeer(deer) && deer.band === trip.band ? deer : undefined;
};

/** A herd is as near as its closest living deer. An occupied herd can still offer another quarry. */
export function nearestQuarry(
	animals: readonly Dog[],
	fire: MapPoint,
	trips: readonly (HuntTrip | undefined)[],
) {
	let best: number | undefined;
	let closest = huntReach;
	for (let index = 0; index < animals.length; index++) {
		const deer = animals[index] as Dog;
		if (!isDeer(deer) || deer.state === "dead" || deer.state === "gone")
			continue;
		if (
			Math.abs(fire.x - deer.x) > closest ||
			Math.abs(fire.y - deer.y) > closest
		)
			continue;
		const distance = gap(fire, deer);
		if (!(distance <= closest) || (best !== undefined && distance === closest))
			continue;
		if (trips.some((trip) => trip?.target === index && trip.phase !== "return"))
			continue;
		best = index;
		closest = distance;
	}
	return best;
}

export function startHunt(target: number, deer: Dog, at: number): HuntTrip {
	return {
		target,
		band: deer.band,
		started: at,
		ticks: 0,
		nextStrike: 0,
		phase: deer.health < deer.maxHealth ? "follow" : "stalk",
		rations: 0,
	};
}

function move(
	r: Resident,
	to: MapPoint,
	metres: number,
	walkable?: HuntingGround["walkable"],
) {
	if (!walkable) return walk(r, to, metres);
	const distance = gap(r, to);
	const fraction = Math.min(1, metres / (distance || 1));
	const x = r.x + (to.x - r.x) * fraction;
	const y = r.y + (to.y - r.y) * fraction;
	return walkable(x, y) && walk(r, to, metres);
}

function approach(deer: Dog, hunter: Prey, wind: number): MapPoint {
	const distance = gap(deer, hunter);
	const bearing = Math.atan2(hunter.y - deer.y, hunter.x - deer.x);
	const direct = boltDistance(deer, hunter, wind) < approachReach - 0.05;
	const turn = Math.atan2(Math.sin(wind - bearing), Math.cos(wind - bearing));
	// Circle downwind before entering bolting distance when a direct approach would spook the deer.
	const angle = direct ? bearing : bearing + turn;
	const radius = direct ? approachReach : 8;
	if (!direct && distance < 10 && Math.abs(turn) > 0.2) {
		const around = bearing + Math.sign(turn) * 0.3;
		return {
			x: deer.x + Math.cos(around) * Math.max(distance, radius),
			y: deer.y + Math.sin(around) * Math.max(distance, radius),
		};
	}
	return {
		x: deer.x + Math.cos(angle) * radius,
		y: deer.y + Math.sin(angle) * radius,
	};
}

/** The live deer must still own its pack slot, and only a whole body can be consumed. */
export function butcher(trip: HuntTrip, deer: Dog, ground: HuntingGround) {
	if (
		deer.state !== "dead" ||
		quarry(ground.animals(), trip) !== deer ||
		ground.take?.(trip.target) === false
	)
		return 0;
	deer.state = "gone";
	return deerRations;
}

/** Advance the outing in half-second movement and combat ticks at either camp step size. */
export function stepHunt(
	r: Resident,
	trip: HuntTrip,
	end: number,
	ground: HuntingGround,
	notify?: (event: HuntEvent) => void,
): number | undefined {
	const animals = ground.animals();
	const deer = quarry(animals, trip);
	const limit = Math.floor(
		((end - trip.started) * secondsPerHour + 1e-6) / huntTick,
	);
	r.doing = "idle";
	if (!(trip.ticks < limit)) return;
	const herd =
		deer && trip.phase !== "return" && deer.state !== "gone"
			? animals.filter((other) => isDeer(other) && other.band === deer.band)
			: [];
	const hunter: Prey = {
		x: r.x,
		y: r.y,
		profile: r.profile,
		weapon: "knife",
		stance: "attack",
		down: false,
		target: 0,
	};
	const company = [hunter];
	const targets = deer ? [deer] : [];
	const next = [trip.nextStrike];
	const afloat = (point: MapPoint) =>
		swims(ground.depth?.(point.x, point.y) ?? 0);
	while (trip.ticks < limit) {
		const seconds = ++trip.ticks * huntTick;
		const at = trip.started + seconds / secondsPerHour;
		if (
			trip.phase !== "return" &&
			(!deer || deer.state === "gone" || seconds >= huntTime * secondsPerHour)
		) {
			trip.phase = "return";
			if (deer && deer.state !== "gone") deer.rest = undefined;
			notify?.({ kind: "huntEscaped", name: r.name });
		}
		if (trip.phase === "return") {
			r.doing = "toFire";
			r.reason = "returning from the hunt";
			// Return by the same direct movement used for other camp jobs.
			const ticks = limit - trip.ticks + 1;
			trip.ticks = limit;
			return walk(r, r.standAt, (pace / secondsPerHour) * huntTick * ticks)
				? trip.rations
				: undefined;
		}
		if (!deer) break;
		if (deer.state === "dead") {
			r.reason = "butchering a deer";
			if (move(r, deer, (pace / secondsPerHour) * huntTick, ground.walkable)) {
				trip.rations = butcher(trip, deer, ground);
				r.pack.rations += trip.rations;
				trip.phase = "return";
			}
			continue;
		}
		const wind = ground.wind(at);
		// Whoever sets out in deep water this tick covers no more than a swimmer.
		const starts = {
			hunter: { x: r.x, y: r.y },
			deer: { x: deer.x, y: deer.y },
		};
		hunter.x = r.x;
		hunter.y = r.y;
		hunter.gait = "walk";
		if (trip.phase === "follow") {
			r.reason = "following a wounded deer";
			hunter.gait = "run";
			move(
				r,
				deer,
				((pace * runFactor) / secondsPerHour) * huntTick,
				ground.walkable,
			);
		} else {
			r.reason = "stalking a deer";
			const sneaking = gap(deer, r) <= noticeDistance(deer, hunter, wind) + 2;
			hunter.gait = sneaking ? "sneak" : "walk";
			move(
				r,
				approach(deer, hunter, wind),
				(pace / secondsPerHour) * huntTick * (sneaking ? sneakPace : 1),
				ground.walkable,
			);
		}
		hunter.x = r.x;
		hunter.y = r.y;
		const random = seededRandom(r.seed ^ Math.imul(trip.ticks, 0x9e3779b1));
		const events = stepDeer(
			deer,
			trip.target,
			herd,
			company,
			seconds,
			huntTick,
			random,
			wind,
		);
		if (afloat(starts.hunter))
			holdToSwim(r, starts.hunter, swimSpeed({ kind: "person" }), huntTick);
		if (afloat(starts.deer))
			holdToSwim(deer, starts.deer, swimSpeed(deer), huntTick);
		hunter.x = r.x;
		hunter.y = r.y;
		if (events.length) {
			ground.died?.(trip.target, deer, at);
			continue;
		}
		if (
			trip.phase !== "stalk" ||
			deer.state === "flee" ||
			gap(deer, r) > strikeReach
		)
			continue;
		next[0] = trip.nextStrike;
		const strike = strikeMember(
			targets,
			hunter,
			0,
			seconds,
			random,
			at,
			next,
			afloat,
		);
		trip.nextStrike = next[0] ?? 0;
		if (strike?.type === "strike" && strike.hit) {
			trip.phase = "follow";
			if (strike.slain) ground.died?.(trip.target, deer, at);
		}
	}
	return undefined;
}
