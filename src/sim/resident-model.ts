import type { Fire, Lighting } from "./camp";
import { burning } from "./camp";
import {
	type FieldProfile,
	maximumCondition,
	worstWound,
} from "./field-character";
import { HOURS_PER_DAY } from "./game-clock";
import type { MapPoint } from "./point";
import type { HuntingGround } from "./resident-hunt";

/** Wood the resident starts with: enough for the first night and the day after. */
export const startWood = 8;
/** It gathers wood when it has less than this by day, and brings back this many pieces a trip. */
export const woodLow = 14;
export const woodTrip = 6;
/** Game hours to gather a piece of wood, to pick a plant, to cook a ration and to eat. */
export const woodHours = 0.1;
export const pickHours = 0.15;
export const cookHours = 0.25;
export const eatHours = 0.2;
/** Plain food it starts with, in rations; hunger starts a little under sated. */
export const startRations = 2;
export const startHunger = 70;
/** What a handful of berries, a raw ration and a cooked one give back: the values of `content/field-inventory.ts`. */
export const mealFood = { berries: 8, ration: 30, hotMeal: 45 };
/** Hours of healing a handful of herbs takes off a wound: the value of `herbs` in `content/field-inventory.ts`. */
export const herbHealing = 8;
/** It eats when hunger is under the first number, and up to the second; under the third it eats even at night. */
export const hungry = 55;
export const sated = 70;
export const starving = 30;
/** Extra hunger points a resident needs to return to duty once relieved. */
export const roleHungerMargin = 15;
/** It forages when its food in hand, counted in hunger points, is under this. */
export const foodLow = 40;
/** How far from its fire it goes to pick, in metres. */
export const forageReach = 70;
/** Walking pace in metres per game hour (1.3 m/s). */
export const pace = 4680;
/** The longest step of the loop, in game hours. */
export const chunk = 0.02;
/** Night, when it sleeps: from this hour to the morning one. */
const bedtime = 21;
export const morning = 6.5;
/** From this hour to the morning it wants a fire lit; by day its tasks stop an hour before. */
export const duskFrom = 18;
export const workUntil = 17;
/** Below this warmth it wants a fire; asleep it wakes for one below the second number. */
export const chilly = 45;
export const chillyAsleep = 60;
/** Warmth gained an hour by a lit fire, and lost an hour off it at night, or gained by day. */
export const fireGain = 25;
export const nightLoss = 12;
export const rainLoss = 4;
export const dayGain = 4;
/** Extra healing a wound gets an hour while it rests or sits by a fire, in hours of its time left. */
export const restHealing = 0.5;
/** Metres: how close counts as arrived. */
const near = 0.15;
/** A hostile within this many metres makes it run; within the second one it is caught and bitten. */
export const alarm = 30;
export const caught = 1.6;
/** It runs this many times its walking pace, and is bitten once an hour at most. */
export const runFactor = 1.7;
export const biteEvery = 1;
/** The strength of whatever bites it: a pack dog's (the same bite as the company meets). */
export const biteStrength = 10;
/** The longest step of the loop out of sight, in game hours, and how far from the company counts as out of sight. */
export const farChunk = 0.25;
export const farFrom = 120;

/** A plant that bears fruit: where it is, and what it gives. */
export type Plant = { id: string; at: MapPoint; kind: "berries" | "herbs" };

/** What the resident asks of the world around it: the ripe plants near a point, and picking one clean. */
export type ResidentWorld = {
	ripe(from: MapPoint, reach: number, hours: number): Plant[];
	/** Picks the plant clean at `hours`; how many handfuls it gave. */
	pick(id: string, hours: number): number;
	/** The hostile animals within `reach` metres of a point, where they stand. */
	threats(from: MapPoint, reach: number): MapPoint[];
	hunting?: HuntingGround;
	/** Water depth over the ground, in metres: a resident in deep water swims, slowly (see `swims`). */
	depth?(x: number, y: number): number;
};

/** A world with nothing to pick and nothing to fear. */
export const barren: ResidentWorld = {
	ripe: () => [],
	pick: () => 0,
	threats: () => [],
};

export const residentRoles = [
	"fireKeeper",
	"forager",
	"woodcutter",
	"hunter",
	"cook",
] as const;
export type ResidentRole = (typeof residentRoles)[number];

/** Shared food keeps its original form so a withdrawal can still be eaten or cooked. */
export type CampStock = {
	wood: number;
	berries: number;
	rations: number;
	/** Rations the camp cook has cooked and left at the fire: a resident eats one hot, with no cooking of its own. */
	pot?: number;
};
/** The most the cook keeps ready at once. */
export const potMost = 4;
export const stockFood = (stock: CampStock) => stock.berries + stock.rations;

export type CampWork = {
	stock: CampStock;
	role?: ResidentRole;
	hunt?: { active: boolean; step(): boolean };
};

/** What it is doing, with the short reason that put it there. */
export type Doing =
	| "idle"
	| "toFire"
	| "lighting"
	| "toBed"
	| "sleeping"
	| "eating"
	| "cooking"
	| "foraging"
	| "gathering"
	| "treating"
	| "fleeing"
	| "dead";

/** A job that takes a while where it stands, and ends at `until`. */
export type Task = {
	kind: "wood" | "forage" | "cook" | "stew" | "serve" | "eat" | "treat";
	until: number;
	plant?: Plant;
};

/** How and when a resident died, and whether its body has been laid in the region's loot yet. */
type Death = {
	at: number;
	cause: "hunger" | "wounds";
	laid: boolean;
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
	/** The bed is under a roof (a hut): in rain, or cold with no fire to be had, it goes there by day too. */
	roofed?: boolean;
	woodAt: MapPoint;
	/** Its body and its needs are a member's (`FieldProfile`); only warmth is its own. */
	profile: FieldProfile;
	warmth: number;
	doing: Doing;
	reason: string;
	/** The game hour of the last bite it took, so a pack at its heels does not bite every step. */
	bitten?: number;
	/** Set once it is dead: a dead resident stays dead, where it fell. */
	dead?: Death;
	/** Game hours (on the clock) this state is brought up to. */
	clock: number;
	/** Which of the camp's names it bears: an index into the catalog's resident names, distinct inside a camp. */
	name: number;
	/** Its place in the camp, from 0: it fixes where its bed, its standing place and its wood lie round the fire. */
	index: number;
};

/** The most residents a camp holds, and how many names the catalog gives them. */
export const campMost = 5;
export const residentNames = 12;

/** A spot round the fire: `degrees` counter-clockwise from the east, `radius` metres out. */
const round = (at: MapPoint, radius: number, degrees: number): MapPoint => ({
	x: at.x + Math.cos((degrees * Math.PI) / 180) * radius,
	y: at.y + Math.sin((degrees * Math.PI) / 180) * radius,
});
/** The beds of the residents after the first, on the west half of a wider ring, and their standing places east. */
const bedTurns = [120, 200, 240, 80];
const standSpots = [
	{ radius: 2, degrees: 50 },
	{ radius: 2, degrees: -50 },
	{ radius: 1.4, degrees: 100 },
	{ radius: 1.4, degrees: -100 },
];

/**
 * Where its bed, its standing place and its wood lie from the fire. The first resident keeps the places the single one
 * always had; each other one has its own bed and standing place, so no two share a spot (a test keeps beds 1.9 m and
 * standing places 1.5 m apart).
 */
export const bedOf = (at: MapPoint, index = 0) =>
	index === 0
		? { x: at.x - 1.8, y: at.y + 0.6 }
		: round(at, 3, bedTurns[(index - 1) % bedTurns.length] as number);
export const standOf = (at: MapPoint, index = 0) => {
	if (index === 0) return { x: at.x + 1, y: at.y };
	const spot = standSpots[(index - 1) % standSpots.length] as {
		radius: number;
		degrees: number;
	};
	return round(at, spot.radius, spot.degrees);
};
export const woodOf = (at: MapPoint, index = 0) => ({
	x: at.x + 5 + index * 0.9,
	y: at.y - 7,
});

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
	role?: ResidentRole;
	stock: CampStock;
	hurt: boolean;
	/** Dead: it lies where it fell, with no fire. */
	dead: boolean;
	seed: number;
	/** Its catalog name (an index) and its place in the camp, from 0. */
	name: number;
	index: number;
};

export const clamp = (value: number) =>
	Math.max(0, Math.min(maximumCondition, value));
export const hourOf = (hours: number) =>
	((hours % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
export const isBedtime = (hour: number) => hour >= bedtime || hour < morning;

/** Whether its fire burns at `hours`. */
export const lit = (resident: Resident, hours: number) =>
	resident.fire !== undefined && burning(resident.fire, hours);

/** Moves it toward a point by up to `metres`, facing it; whether it is there. */
export function walk(resident: Resident, to: MapPoint, metres: number) {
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
export const foodValue = ({
	berries,
	rations,
}: Pick<CampStock, "berries" | "rations">) =>
	berries * mealFood.berries + rations * mealFood.ration;
export const foodInHand = ({ pack }: Resident) => foodValue(pack);

export const woundOpen = (r: Resident, at: number) =>
	worstWound(r.profile, at) !== undefined;
