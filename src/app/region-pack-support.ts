import type { CombatCue } from "../render/combat-poses";
import type { Weapon } from "../sim/combat";
import {
	HOURS_PER_DAY,
	SIMULATION_MILLISECONDS_PER_HOUR,
} from "../sim/game-clock";
import { bandits, type Dog } from "../sim/pack";
import type { MapPoint } from "../sim/point";
import { seededRandom } from "../sim/random";
import type { Translator } from "../ui/catalogs/format-message";
import type { FloatBar, FloatPop } from "../ui/combat-floats";
import type { JournalEntry } from "../ui/region-hud-panels";

export const gap = (a: MapPoint, b: MapPoint) =>
	Math.hypot(a.x - b.x, a.y - b.y);
/** A point just short of a dog on the way from a member, so the two never share the ground. */
const standoff = 1.1;
export const outside = (dog: MapPoint, from: MapPoint): MapPoint => {
	const length = gap(dog, from);
	if (length <= standoff) return from;
	return {
		x: dog.x + ((from.x - dog.x) / length) * standoff,
		y: dog.y + ((from.y - dog.y) / length) * standoff,
	};
};

/** The weapon a member wields: a blade in a hand or the tool slot; everything else is a fist. */
export const weaponOf = (
	items: readonly { kind: string; at: unknown }[],
): Weapon => {
	const wielded = items
		.filter(
			({ at }) => at === "rightHand" || at === "leftHand" || at === "tool",
		)
		.map(({ kind }) => kind);
	return wielded.includes("sword")
		? "sword"
		: wielded.includes("knife")
			? "knife"
			: "fists";
};

/** Raiders walk in on about half the days, between these hours, some way from the company. */
const raidStart = 9;
const raidEnd = 16;

/** The band that shows up on this day at this hour, if one does: a day never brings two. */
export function raiders(
	day: number,
	hour: number,
	lead: MapPoint,
	last: number,
	distance: number,
): Dog[] | undefined {
	if (last >= day || hour < raidStart || hour >= raidEnd) return undefined;
	const draw = seededRandom(day + 313);
	if (draw() >= 0.5) return undefined;
	const bearing = draw() * 2 * Math.PI;
	return bandits(
		{
			x: lead.x + Math.cos(bearing) * distance,
			y: lead.y + Math.sin(bearing) * distance,
		},
		day,
		2 + Math.floor(draw() * 2),
	);
}

/** What the body of a slain hostile holds: a ditchdog's meat, or a raider's blade and ration. */
export const spoils = (dog: Dog): readonly string[] =>
	dog.kind === "bandit" ? [dog.weapon ?? "knife", "rations"] : ["meat", "meat"];

/** What the pack session needs from the rest of the game. */
export type PackHooks = {
	view: () => {
		dogAt(point: MapPoint): number;
		/** Ground a hostile may be shoved onto; all of it while the view does not say. */
		walkable?: (x: number, y: number) => boolean;
		placements(): { position: MapPoint }[];
		markers(): (MapPoint & { visible: boolean })[];
		dogMarkers(): (MapPoint & { visible: boolean })[];
		cue(index: number, pose?: CombatCue, ms?: number): void;
		/** Draws a member's blade into the right hand, or sheathes it. */
		draw(index: number, on: boolean): void;
		blood: {
			spray(point: MapPoint, bodyHeight: number): void;
			stain(point: MapPoint, diameter: number, life: number): void;
			frame(elapsed: number, reduced: boolean): void;
		};
		showPack(
			dogs: readonly Dog[],
			elapsed: number,
			reduced: boolean,
			inspected?: number,
			cues?: readonly { dog: number; pose: CombatCue; ms: number }[],
		): void;
	};
	clock: { elapsed(): number; hours(): number };
	journal: (message: JournalEntry["message"], point: MapPoint) => void;
	/** Walks one member to a point. */
	walk: (index: number, point: MapPoint) => void;
	/** Stops the clock when a fight starts. */
	pause: () => void;
	/** The members the player has selected, in roster order. */
	chosen: () => number[];
	/** Opens a menu of named actions at a screen point. */
	menu: (
		title: string,
		entries: readonly (readonly [string, () => void])[],
		point: MapPoint,
	) => void;
	translator: () => Translator;
	/** A dog died at a point: its body stays. */
	slain: (dog: number, point: MapPoint, items: readonly string[]) => void;
	/** A sound of the fight at a map point. */
	sound: (
		kind: "bite" | "blow" | "cry" | "yelp" | "fall" | "whoosh",
		point: MapPoint,
		volume?: number,
	) => void;
	/** Bars over the entities and numbers rising from them. */
	floats: {
		update(bars: readonly FloatBar[]): void;
		pop(pop: FloatPop): void;
	};
};

/** A stain lasts one game day. */
export const stainLife = HOURS_PER_DAY * SIMULATION_MILLISECONDS_PER_HOUR;

/** Whether a member has a blade out: armed, on their feet and a hostile within sight. */
export const bladeOut = (
	armed: boolean,
	at: MapPoint | undefined,
	down: boolean,
	dogs: readonly Dog[],
	sight = 25,
) =>
	armed &&
	!down &&
	!!at &&
	dogs.some(
		({ state, x, y }) =>
			state !== "dead" &&
			state !== "gone" &&
			state !== "flee" &&
			gap({ x, y }, at) <= sight,
	);
