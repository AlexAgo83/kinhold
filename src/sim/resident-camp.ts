import { burning } from "./camp";
import { isDead } from "./field-character";
import type { MapPoint } from "./point";
import { seededRandom } from "./random";
import { advance, createResident, die } from "./resident";
import {
	barren,
	type CampStock,
	campMost,
	chunk,
	farChunk,
	type Resident,
	type ResidentRole,
	type ResidentWorld,
	residentNames,
	roleHungerMargin,
	starving,
	stockFood,
} from "./resident-model";

// A camp shares a fire and supplies (docs/design/npc-life.md).

export type Camp = {
	residents: Resident[];
	stock: CampStock;
	/** Assignments in resident order. Dead residents and residents relieved of duty have no role. */
	roles: (ResidentRole | undefined)[];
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
	| { kind: "role"; name: number; role?: ResidentRole }
	| { kind: "stock"; supply: "wood" | "food" | "both" };

/** Keeps fit residents on duty and fills vacancies in camp order for the fire, seed order for gathering. */
function assignRoles(
	residents: Resident[],
	previous: Camp["roles"] = [],
): Camp["roles"] {
	const roles: Camp["roles"] = [];
	const waiting: { at: number; seed: number }[] = [];
	let firstFit: number | undefined;
	for (const [at, resident] of residents.entries()) {
		const role = previous[at];
		const threshold =
			role === undefined ? starving + roleHungerMargin : starving;
		const eligible =
			!resident.dead && resident.profile.needs.hunger >= threshold;
		roles.push(eligible ? role : undefined);
		if (!eligible) continue;
		firstFit ??= at;
		if (role === undefined) waiting.push({ at, seed: resident.seed });
	}
	if (!roles.includes("fireKeeper") && firstFit !== undefined)
		roles[firstFit] = "fireKeeper";

	waiting.sort((a, b) => a.seed - b.seed);
	for (const { at, seed } of waiting) {
		if (roles[at] !== undefined) continue;
		roles[at] = !roles.includes("forager")
			? "forager"
			: !roles.includes("woodcutter") || seed % 2 !== 0
				? "woodcutter"
				: "forager";
	}
	return roles;
}

/** Wraps residents already made into a camp. */
export function campOf(residents: Resident[]): Camp {
	const camp: Camp = {
		residents,
		stock: { wood: 0, berries: 0, rations: 0 },
		roles: assignRoles(residents),
		base: barren,
		worlds: [],
	};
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
 * Advances supply transfers and jobs in short steps nearby and coarse steps out of sight. Far camps skip hostile checks.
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
	const step = far ? farChunk : chunk;
	const limit = far ? (4000 * farChunk) / chunk : 4000;
	let steps = 0;
	while (
		camp.residents.some((r) => !r.dead && r.clock < hours) &&
		steps++ < limit
	) {
		const woodBefore = camp.stock.wood;
		const foodBefore = stockFood(camp.stock);
		const lighting = camp.residents.find((r) => !r.dead && r.lighting);
		// A camp can still light a fire when nobody is fit for duty.
		const keeper =
			camp.residents[camp.roles.indexOf("fireKeeper")] ??
			camp.residents.find((r) => !r.dead);
		camp.residents.forEach((r, at) => {
			if (r.dead || r.clock >= hours) return;
			if (isDead(r.profile)) {
				die(r, r.clock);
				return;
			}
			const dt = Math.min(step, hours - r.clock);
			const role = camp.roles[at];
			advance(
				r,
				r.clock,
				dt,
				camp.worlds[at] as ResidentWorld,
				far,
				keeper === r && (!lighting || lighting === r),
				{ stock: camp.stock, role },
			);
			if (isDead(r.profile)) die(r, r.clock + dt);
			r.clock += dt;
		});
		shareFire(camp);
		const roles = assignRoles(camp.residents, camp.roles);
		roles.forEach((role, at) => {
			const resident = camp.residents[at];
			if (resident && !resident.dead && role !== camp.roles[at])
				notify?.({ kind: "role", name: resident.name, role });
		});
		camp.roles = roles;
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
