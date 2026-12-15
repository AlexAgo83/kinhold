import { burning } from "./camp";
import { isDead } from "./field-character";
import type { Dog } from "./pack";
import type { MapPoint } from "./point";
import { seededRandom } from "./random";
import { advance, createResident, die } from "./resident";
import {
	foodPerResident,
	type HuntEvent,
	type HuntingGround,
	type HuntTrip,
	nearestQuarry,
	quarry,
	retryAfter,
	secondHunterAfter,
	startHunt,
	stepHunt,
} from "./resident-hunt";
import { shareSupplies } from "./resident-life";
import {
	barren,
	type CampStock,
	campMost,
	chunk,
	farChunk,
	hourOf,
	morning,
	type Resident,
	type ResidentRole,
	type ResidentWorld,
	residentNames,
	roleHungerMargin,
	starving,
	stockFood,
	workUntil,
} from "./resident-model";

// A camp shares a fire and supplies (docs/design/npc-life.md).

export type Camp = {
	residents: Resident[];
	stock: CampStock;
	/** Assignments in resident order, including a fallback keeper when nobody is fit. */
	roles: (ResidentRole | undefined)[];
	/** The duty each resident would rather have, from who they were (a history record): honoured when fit, else the camp's own rules. */
	duties?: (ResidentRole | undefined)[];
	hunts: (HuntTrip | undefined)[];
	huntAfter: number;
	/** The world of the current step, which each resident's own view of it reads through. */
	base: ResidentWorld;
	/** One view of the world a resident, made once: the base world, without the plants another resident is walking to. */
	worlds: ResidentWorld[];
};

/** The seed of the resident at `index`: the first keeps `seed`, the others are mixed from it so no two look alike. */
export const residentSeed = (seed: number, index: number) =>
	index === 0
		? seed
		: Math.imul(seed ^ Math.imul(index, 0x9e3779b1), 0x85ebca6b) >>> 0 || index;

/** How many residents a game's camp holds: three to five, drawn from the world seed. */
export const campSizeOf = (worldSeed: number) =>
	3 + Math.floor(seededRandom(worldSeed ^ 0x5ca1ab1e)() * (campMost - 2));

/** The catalog names a camp of `size` bears: distinct, drawn from the seed. */
export function campNames(seed: number, size: number): number[] {
	const draw = seededRandom(seed ^ 0x6e616d65);
	const pool = Array.from({ length: residentNames }, (_, name) => name);
	for (let i = 0; i < size; i++) {
		const other = i + Math.floor(draw() * (pool.length - i));
		[pool[i], pool[other]] = [pool[other] as number, pool[i] as number];
	}
	return pool.slice(0, size);
}

/** The plant ids the other residents are on their way to pick or picking. */
const claimed = (camp: Camp, mine: number, id: string) =>
	camp.residents.some(
		(other, at) =>
			at !== mine &&
			!other.dead &&
			other.task?.kind === "forage" &&
			other.task.plant?.id === id,
	);

export type CampEvent =
	| HuntEvent
	| { kind: "role"; name: number; role?: ResidentRole }
	| { kind: "stock"; supply: "wood" | "food" | "both" };

const emptyGround: HuntingGround = { animals: () => [], wind: () => 0 };

function foodShort(camp: Camp) {
	const food = stockFood(camp.stock);
	let needed = 0;
	for (const r of camp.residents) {
		if (!r.dead) needed += foodPerResident;
	}
	return food < needed;
}

function nearbyQuarry(camp: Camp) {
	const fire = camp.residents[0]?.fireAt;
	const ground = camp.base.hunting;
	return fire && ground
		? nearestQuarry(ground.animals(), fire, camp.hunts)
		: undefined;
}

const huntingHours = (hour: number) => hour >= morning && hour < workUntil;

function availableQuarry(camp: Camp, at: number) {
	if (
		camp.base.hunting &&
		at >= camp.huntAfter &&
		huntingHours(hourOf(at)) &&
		foodShort(camp)
	)
		return nearbyQuarry(camp);
}

const fitForDuty = (
	r: Resident,
	previous: Camp["roles"] | undefined,
	at: number,
) =>
	!r.dead &&
	r.profile.needs.hunger >=
		starving + (previous && !previous[at] ? roleHungerMargin : 0);

/** The first fit resident keeps the fire. Other duties are filled in seed order. */
function assignRoles(
	camp: Camp,
	at: number,
	previous?: Camp["roles"],
	quarryInRange = false,
): Camp["roles"] {
	const { residents, hunts } = camp;
	const roles: Camp["roles"] = Array<ResidentRole | undefined>(
		residents.length,
	).fill(undefined);
	const gatherers: number[] = [];
	let keeper: number | undefined;
	let fallback: number | undefined;
	const wish = camp.duties ?? [];
	const fit: number[] = [];
	for (let index = 0; index < residents.length; index++) {
		const r = residents[index] as Resident;
		if (!r.dead) fallback ??= index;
		if (fitForDuty(r, previous, index)) fit.push(index);
	}
	// The first fit resident keeps the fire, unless a fit keeper by trade is there.
	keeper = fit.find((index) => wish[index] === "fireKeeper") ?? fit[0];
	for (const index of fit) if (index !== keeper) gatherers.push(index);
	keeper ??= fallback;
	if (keeper !== undefined) roles[keeper] = "fireKeeper";
	gatherers.sort(
		(a, b) => (residents[a] as Resident).seed - (residents[b] as Resident).seed,
	);
	// Hunters are taken from the end: hunters by trade go last, so first; those with another trade never hunt unless already out.
	const lean = (index: number) =>
		wish[index] === "hunter" ? 2 : wish[index] === undefined ? 1 : 0;
	gatherers.sort((a, b) => lean(a) - lean(b));
	let active = 0;
	let second = false;
	for (const hunt of hunts) {
		if (!hunt) continue;
		active++;
		if (at - hunt.started >= secondHunterAfter) second = true;
	}
	const wanted = gatherers.length >= 4 && second ? 2 : 1;
	if (
		gatherers.length >= 2 &&
		active < wanted &&
		(quarryInRange || availableQuarry(camp, at) !== undefined)
	) {
		for (
			let rank = gatherers.length - 1;
			rank >= 0 && active < wanted;
			rank--
		) {
			const index = gatherers[rank] as number;
			if (hunts[index] || lean(index) === 0) continue;
			roles[index] = "hunter";
			active++;
		}
	}
	let rank = 0;
	for (const index of gatherers) {
		if (hunts[index] || roles[index] === "hunter") roles[index] = "hunter";
		else if (
			wish[index] &&
			wish[index] !== "hunter" &&
			wish[index] !== "fireKeeper"
		)
			roles[index] = wish[index];
		else {
			const { seed } = residents[index] as Resident;
			roles[index] =
				rank === 2
					? "cook"
					: rank === 0 || (rank > 2 && seed % 2 === 0)
						? "forager"
						: "woodcutter";
			rank++;
		}
	}
	return roles;
}

function updateRoles(
	camp: Camp,
	at: number,
	notify?: (event: CampEvent) => void,
	quarryInRange = false,
) {
	const roles = assignRoles(camp, at, camp.roles, quarryInRange);
	if (notify) {
		for (let index = 0; index < roles.length; index++) {
			const role = roles[index];
			const resident = camp.residents[index];
			if (resident && !resident.dead && role !== camp.roles[index])
				notify({ kind: "role", name: resident.name, role });
		}
	}
	camp.roles = roles;
}

export function huntingDeer(camp: Camp, deer: Dog) {
	const animals = camp.base.hunting?.animals();
	return (
		animals !== undefined &&
		camp.hunts.some(
			(trip) =>
				trip && trip.phase !== "return" && quarry(animals, trip) === deer,
		)
	);
}

function huntWork(
	camp: Camp,
	r: Resident,
	index: number,
	dt: number,
	notify?: (event: CampEvent) => void,
) {
	const ground = camp.base.hunting ?? emptyGround;
	let trip = camp.hunts[index];
	if (!trip) {
		if (camp.roles[index] !== "hunter") return false;
		const target = availableQuarry(camp, r.clock);
		const deer = target === undefined ? undefined : ground.animals()[target];
		if (!deer || target === undefined) return false;
		trip = startHunt(target, deer, r.clock);
		// Pack rest is on the company's fight clock until the resident takes over.
		deer.rest = undefined;
		camp.hunts[index] = trip;
	}
	const end = r.clock + dt;
	const rations = stepHunt(r, trip, end, ground, notify);
	if (rations !== undefined) {
		camp.hunts[index] = undefined;
		if (rations > 0) {
			shareSupplies(r, camp, rations);
			notify?.({ kind: "huntReturned", name: r.name, rations });
		} else camp.huntAfter = end + retryAfter;
	}
	return true;
}

/** Wraps residents already made into a camp. */
export function campOf(residents: Resident[]): Camp {
	const camp: Camp = {
		residents,
		stock: { wood: 0, berries: 0, rations: 0 },
		roles: [],
		hunts: [],
		huntAfter: 0,
		base: barren,
		worlds: [],
	};
	camp.roles = assignRoles(camp, residents[0]?.clock ?? 0);
	camp.worlds = residents.map((_, mine) => ({
		ripe: (from, reach, hours) =>
			camp.base
				.ripe(from, reach, hours)
				.filter(({ id }) => !claimed(camp, mine, id)),
		pick: (id, hours) => camp.base.pick(id, hours),
		threats: (from, reach) => camp.base.threats(from, reach),
	}));
	return camp;
}

/** A camp of `size` residents (one to five) at `fireAt`: each drawn from its own seed, with its own name and place. */
export function createCamp(
	seed: number,
	fireAt: MapPoint,
	hours: number,
	size: number,
): Camp {
	const count = Math.max(1, Math.min(campMost, Math.floor(size)));
	const names = campNames(seed, count);
	return campOf(
		Array.from({ length: count }, (_, index) =>
			createResident(
				residentSeed(seed, index),
				fireAt,
				hours,
				index,
				index === 0 && count === 1 ? 0 : (names[index] as number),
			),
		),
	);
}

/** Lets a resident without a burning fire take the one another resident of the camp keeps. */
function shareFire(camp: Camp) {
	let lit: Resident["fire"];
	for (const r of camp.residents)
		if (
			r.fire &&
			burning(r.fire, r.clock) &&
			(!lit || r.fire.litAt > lit.litAt)
		)
			lit = r.fire;
	if (!lit) return;
	for (const r of camp.residents)
		if (!r.dead && !(r.fire && burning(r.fire, r.clock))) {
			r.fire = { ...lit };
			r.lighting = undefined;
		}
}

/**
 * Advances supply transfers and jobs. Far camps take coarser steps and skip hostile checks.
 * A dead resident stays where it fell.
 */
export function stepCamp(
	camp: Camp,
	hours: number,
	world: ResidentWorld = barren,
	far = false,
	notify?: (event: CampEvent) => void,
) {
	camp.base = world;
	let steps = 0;
	while (steps++ < 4000) {
		let at = Number.POSITIVE_INFINITY;
		let pending = false;
		for (const r of camp.residents) {
			if (r.dead) continue;
			at = Math.min(at, r.clock);
			pending ||= r.clock < hours;
		}
		if (!pending) break;
		const hour = hourOf(at);
		const daylight = huntingHours(hour);
		const active = camp.hunts.some(Boolean);
		const needsHunter =
			world.hunting &&
			daylight &&
			!camp.roles.includes("hunter") &&
			at >= camp.huntAfter &&
			foodShort(camp);
		const herd =
			world.hunting &&
			((far && !active) || needsHunter) &&
			nearbyQuarry(camp) !== undefined;
		const hunting = active || (herd && daylight);
		// Near the next hunting window, land on dawn instead of skipping its first decision.
		const toMorning = hour < morning ? morning - hour : 24 - hour + morning;
		const step =
			far && !hunting
				? Math.min(farChunk, herd && !daylight ? toMorning : farChunk)
				: chunk;
		if (herd && needsHunter) updateRoles(camp, at, notify, true);
		const woodBefore = camp.stock.wood;
		const foodBefore = stockFood(camp.stock);
		const lighting = camp.residents.find((r) => !r.dead && r.lighting);
		for (let index = 0; index < camp.residents.length; index++) {
			const r = camp.residents[index] as Resident;
			if (r.dead || r.clock >= hours) continue;
			if (isDead(r.profile)) {
				die(r, r.clock);
				continue;
			}
			const dt = Math.min(step, hours - r.clock);
			const role = camp.roles[index];
			advance(
				r,
				r.clock,
				dt,
				camp.worlds[index] as ResidentWorld,
				far,
				role === "fireKeeper" && (!lighting || lighting === r),
				{
					stock: camp.stock,
					role,
					hunt:
						camp.hunts[index] || role === "hunter"
							? {
									active: !!camp.hunts[index],
									step: () => huntWork(camp, r, index, dt, notify),
								}
							: undefined,
				},
			);
			if (isDead(r.profile)) die(r, r.clock + dt);
			r.clock += dt;
		}
		shareFire(camp);
		for (let index = 0; index < camp.residents.length; index++) {
			if (!camp.residents[index]?.dead) continue;
			const trip = camp.hunts[index];
			const animals = trip && world.hunting?.animals();
			const deer = trip && animals && quarry(animals, trip);
			if (deer && trip && trip.phase !== "return") deer.rest = undefined;
			camp.hunts[index] = undefined;
		}
		updateRoles(camp, Math.min(at + step, hours), notify);
		const woodGone = woodBefore > 0 && camp.stock.wood === 0;
		const foodGone = foodBefore > 0 && stockFood(camp.stock) === 0;
		if (woodGone || foodGone)
			notify?.({
				kind: "stock",
				supply: woodGone && foodGone ? "both" : woodGone ? "wood" : "food",
			});
	}
	for (const r of camp.residents) r.clock = Math.max(r.clock, hours);
}
