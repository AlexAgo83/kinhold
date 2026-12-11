import { burning } from "./camp";
import { isDead } from "./field-character";
import type { MapPoint } from "./point";
import { seededRandom } from "./random";
import { advance, createResident, die } from "./resident";
import {
	barren,
	campMost,
	chunk,
	farChunk,
	type Resident,
	type ResidentWorld,
	residentNames,
} from "./resident-model";

// A camp: the residents round one fire, each with its own needs, bed, pack and life (docs/design/npc-life.md).

export type Camp = {
	residents: Resident[];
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

/** Wraps residents already made into a camp. */
export function campOf(residents: Resident[]): Camp {
	const camp: Camp = { residents, base: barren, worlds: [] };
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
 * Brings every resident up to `hours`, in the same short steps and in turn, so a fire one lights warms the others in
 * the step that follows. Out of sight the steps are the longer `farChunk`. A dead resident stays where it fell.
 */
export function stepCamp(
	camp: Camp,
	hours: number,
	world: ResidentWorld = barren,
	far = false,
) {
	camp.base = world;
	const step = far ? farChunk : chunk;
	let steps = 0;
	while (camp.residents.some((r) => r.clock < hours) && steps++ < 4000) {
		// Only the first resident still alive and not already lighting may light the fire.
		const keeper = camp.residents.findIndex((r) => !r.dead);
		camp.residents.forEach((r, at) => {
			if (r.clock >= hours) return;
			const dt = Math.min(step, hours - r.clock);
			if (!r.dead) {
				advance(
					r,
					r.clock,
					dt,
					camp.worlds[at] as ResidentWorld,
					far,
					at === keeper,
				);
				if (isDead(r.profile)) die(r, r.clock + dt);
			}
			r.clock += dt;
		});
		shareFire(camp);
	}
	for (const r of camp.residents) r.clock = Math.max(r.clock, hours);
}
