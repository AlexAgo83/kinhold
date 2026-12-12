import { type Camp, campOf } from "./resident-camp";
import type { HuntTrip } from "./resident-hunt";
import {
	type CampStock,
	campMost,
	type Resident,
	type ResidentRole,
	residentNames,
	residentRoles,
} from "./resident-model";

// What a save keeps of a resident, and how a stored one is read back (docs/design/npc-life.md, step 1).

/** A resident as stored: the same fields, plain data. */
export type ResidentSave = Resident;

const doings = new Set([
	"idle",
	"toFire",
	"lighting",
	"toBed",
	"sleeping",
	"eating",
	"cooking",
	"foraging",
	"gathering",
	"treating",
	"fleeing",
	"dead",
]);
const tasks = new Set([
	"wood",
	"forage",
	"cook",
	"stew",
	"serve",
	"eat",
	"treat",
]);
const parts = [
	"head",
	"torso",
	"belly",
	"leftArm",
	"rightArm",
	"leftLeg",
	"rightLeg",
];

const record = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;
const number = (value: unknown): value is number =>
	typeof value === "number" && Number.isFinite(value);
const point = (value: unknown) =>
	record(value) && number(value.x) && number(value.y);
const count = (value: unknown): value is number => number(value) && value >= 0;

/** Whether a stored profile has the numbers the rules read: health on every part, needs, wounds. */
function profileFits(value: unknown) {
	if (!record(value) || !record(value.health) || !record(value.needs))
		return false;
	const { health, needs, stats, wounds } = value;
	return (
		parts.every((part) => number(health[part])) &&
		["hunger", "fatigue", "morale"].every((need) => number(needs[need])) &&
		Array.isArray(wounds) &&
		wounds.every(
			(wound) =>
				record(wound) &&
				parts.includes(wound.part as string) &&
				number(wound.healsAt) &&
				number(wound.strengthFactor) &&
				typeof wound.bleeding === "boolean",
		) &&
		record(stats) &&
		[stats.melee, stats.strength].every(
			(stat) => record(stat) && number(stat.level),
		)
	);
}

/** A deep copy through JSON: a save holds plain data, and the sim layer has no other clone. */
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** A copy of the resident as a save keeps it. */
export const snapshotResident = (resident: Resident): ResidentSave =>
	clone(resident);

/** The resident a save kept, or nothing when what is stored makes no sense: the game then draws it from its seed. */
export function restoreResident(saved: unknown): Resident | undefined {
	if (!record(saved)) return undefined;
	const { pack, fire, lighting, task, dead } = saved;
	const fits =
		number(saved.seed) &&
		number(saved.x) &&
		number(saved.y) &&
		number(saved.heading) &&
		number(saved.warmth) &&
		number(saved.clock) &&
		typeof saved.doing === "string" &&
		doings.has(saved.doing) &&
		typeof saved.reason === "string" &&
		["fireAt", "standAt", "bedAt", "woodAt"].every((key) =>
			point(saved[key]),
		) &&
		record(pack) &&
		["wood", "berries", "herbs", "rations"].every((key) => count(pack[key])) &&
		profileFits(saved.profile) &&
		(fire === undefined ||
			(point(fire) && number((fire as Record<string, unknown>).litAt))) &&
		(lighting === undefined ||
			(point(lighting) &&
				number((lighting as Record<string, unknown>).until))) &&
		(task === undefined ||
			(record(task) &&
				tasks.has(task.kind as string) &&
				number(task.until) &&
				(task.plant === undefined ||
					(record(task.plant) &&
						typeof task.plant.id === "string" &&
						point(task.plant.at))))) &&
		(saved.name === undefined ||
			(number(saved.name) && saved.name >= 0 && saved.name < residentNames)) &&
		(saved.index === undefined ||
			(number(saved.index) && saved.index >= 0 && saved.index < campMost)) &&
		(saved.bitten === undefined || number(saved.bitten)) &&
		(dead === undefined ||
			(record(dead) &&
				number(dead.at) &&
				(dead.cause === "hunger" || dead.cause === "wounds") &&
				typeof dead.laid === "boolean"));
	// A save from the single resident of old has no name or place: it is the first of its camp, with the first name.
	return fits
		? ({ name: 0, index: 0, ...clone(saved) } as Resident)
		: undefined;
}

/** Camp version 2 keeps outings in progress. Version 1 had only stock and duty history. */
export type ResidentCampSave = {
	version: 2;
	hunts: (HuntTrip | null)[];
	huntAfter: number;
	stock: CampStock;
	roles: (ResidentRole | null)[];
};

export const snapshotCamp = (camp: Camp) => ({
	residents: camp.residents.map(snapshotResident),
	residentCamp: {
		version: 2,
		hunts: camp.residents.map((_, index) => {
			const hunt = camp.hunts[index];
			return hunt ? clone(hunt) : null;
		}),
		huntAfter: camp.huntAfter,
		stock: { ...camp.stock },
		roles: camp.roles.map((role) => role ?? null),
	} satisfies ResidentCampSave,
});

const roleFits = (role: unknown): role is ResidentRole | null =>
	role === null || residentRoles.some((value) => role === value);

function huntFits(hunt: unknown): hunt is HuntTrip {
	return (
		record(hunt) &&
		count(hunt.target) &&
		Number.isInteger(hunt.target) &&
		(hunt.band === undefined || number(hunt.band)) &&
		number(hunt.started) &&
		count(hunt.ticks) &&
		Number.isInteger(hunt.ticks) &&
		count(hunt.nextStrike) &&
		(hunt.phase === "stalk" ||
			hunt.phase === "follow" ||
			hunt.phase === "return") &&
		count(hunt.rations)
	);
}

/** Restores a versioned camp or derives an empty store and assignments for either legacy format. */
export function restoreCamp(saved: unknown, older?: unknown): Camp | undefined {
	const data = record(saved) ? saved.residentCamp : undefined;
	const current =
		record(data) && (data.version === 1 || data.version === 2)
			? data
			: undefined;
	const list =
		record(saved) && Array.isArray(saved.residents)
			? saved.residents
			: Array.isArray(saved)
				? saved
				: older === undefined
					? []
					: [older];
	const entries = list.slice(0, campMost).map(restoreResident);
	const residents = entries.filter(
		(resident): resident is Resident => resident !== undefined,
	);
	if (residents.length === 0) return undefined;
	const camp = campOf(residents);
	const stock = current?.stock;
	if (
		record(stock) &&
		count(stock.wood) &&
		count(stock.berries) &&
		count(stock.rations)
	)
		camp.stock = {
			wood: stock.wood,
			berries: stock.berries,
			rations: stock.rations,
			...(count(stock.pot) ? { pot: stock.pot } : {}),
		};
	const roles = current?.roles;
	if (
		entries.length === residents.length &&
		Array.isArray(roles) &&
		roles.length === residents.length &&
		roles.every(roleFits)
	)
		camp.roles = roles.map((role) => role ?? undefined);
	if (current?.version === 2) {
		const { hunts, huntAfter } = current;
		if (count(huntAfter)) camp.huntAfter = huntAfter;
		if (entries.length === residents.length && Array.isArray(hunts))
			camp.hunts = residents.map((resident, index) => {
				const hunt = hunts[index];
				return huntFits(hunt) &&
					!resident.dead &&
					hunt.started <= resident.clock &&
					hunt.rations <= resident.pack.rations
					? clone(hunt)
					: undefined;
			});
	}
	return camp;
}
