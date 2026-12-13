import { wornGarments } from "../../content/field-inventory";
import type { LootPiece } from "../../content/region-loot";
import type { FightSound } from "../audio/effects";
import type { CombatCue } from "../render/combat-poses";
import { circles, manRadius } from "../sim/bodies";
import type { Weapon } from "../sim/combat";
import {
	HOURS_PER_DAY,
	SIMULATION_MILLISECONDS_PER_HOUR,
} from "../sim/game-clock";
import { npcRaider } from "../sim/npc";
import { bandits, type Dog } from "../sim/pack";
import type { MapPoint } from "../sim/point";
import { seededRandom } from "../sim/random";
import type { Translator } from "../ui/catalogs/format-message";
import type { FloatBar, FloatPop } from "../ui/combat-floats";
import type { JournalEntry } from "../ui/region-hud-panels";

export const gap = (a: MapPoint, b: MapPoint) =>
	Math.hypot(a.x - b.x, a.y - b.y);
/** A gap a member keeps from a hostile's body, in metres, so the two figures never sink into each other. */
const clearance = 0.1;
/**
 * The point where a member coming from `from` stops by a hostile: just clear of its body (a wolf's head,
 * chest or haunches, a raider's shoulders: see `bodies`), along the line from the hostile to the member.
 */
export const outside = (dog: Dog, from: MapPoint): MapPoint => {
	const length = gap(dog, from);
	if (length < 1e-6) return from;
	const way = { x: (from.x - dog.x) / length, y: (from.y - dog.y) / length };
	const body = { ...dog, wolf: dog.kind !== "bandit" };
	let reach = 0;
	for (const circle of circles(body)) {
		// How far out along `way` the member's circle first stops touching this one.
		const along = (circle.x - dog.x) * way.x + (circle.y - dog.y) * way.y;
		const side = Math.hypot(
			circle.x - dog.x - way.x * along,
			circle.y - dog.y - way.y * along,
		);
		const touch = circle.radius + manRadius + clearance;
		if (side < touch)
			reach = Math.max(reach, along + Math.sqrt(touch * touch - side * side));
	}
	// One already at the edge stays put; one standing inside the body steps back out of it.
	if (Math.abs(length - reach) < 0.05) return from;
	return { x: dog.x + way.x * reach, y: dog.y + way.y * reach };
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

/**
 * What the body of a slain hostile holds: a ditchdog's meat, or a raider's ration and all it wore and carried, in
 * the slots it had them in, so the body can be stripped of its gear.
 */
export const spoils = (dog: Dog): readonly LootPiece[] =>
	dog.kind === "deer"
		? []
		: dog.kind !== "bandit"
			? ["meat", "meat"]
			: [
					...(raiderGear(dog) ?? [
						{ kind: dog.weapon ?? "knife", slot: "rightHand" },
					]),
					"rations",
				];

/** What the pack session needs from the rest of the game. */
export type PackHooks = {
	view: () => {
		dogAt(point: MapPoint): number;
		/** Ground a hostile may be shoved onto; all of it while the view does not say. */
		walkable?: (x: number, y: number) => boolean;
		/** Water depth over the ground, in metres: hostiles and members swim, and do not fight, where it is deep. */
		depth?: (x: number, y: number) => number;
		placements(): { position: MapPoint }[];
		markers(): (MapPoint & { visible: boolean })[];
		dogMarkers(): (MapPoint & { visible: boolean })[];
		cue(index: number, pose?: CombatCue, ms?: number): void;
		/** Draws a member's blade into the right hand, or sheathes it. */
		draw(index: number, on: boolean): void;
		/** Turns a standing member toward the hostile they strike (radians, as the pack keeps headings). */
		face(index: number, heading: number): void;
		blood: {
			bleeding(index: number, point: MapPoint | undefined): void;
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
			worn?: readonly (readonly string[] | undefined)[],
		): void;
	};
	clock: { elapsed(): number; hours(): number };
	/** A new game's world seed: wandering bands are drawn from it. Without one, the scripted pack comes. */
	seed?: number;
	/** Browser tests only: neither the scripted dusk pack nor the scripted raiders come. */
	calm?: boolean;
	/** The developer's peaceful mode: no hostile comes, and those about leave. */
	peaceful?: () => boolean;
	deerManaged?: (deer: Dog) => boolean;
	keepsDeer?: (deer: Dog) => boolean;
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
	/** A spared raider (by index in the pack) accepted to join: it moves from the pack into the roster. */
	/** Takes the spared raider into the running company; false if it cannot join. */
	recruit: (dog: Dog) => boolean;
	/** A blow made a member drop the blade in their hand: it falls at their feet. */
	disarmed: (member: number, point: MapPoint) => void;
	/** A dog died at a point: its body stays; a deer's (`game`) whole, to be skinned. */
	slain: (
		dog: number,
		point: MapPoint,
		items: readonly LootPiece[],
		game?: boolean,
	) => void;
	/** A sound of the fight at a map point. */
	sound: (kind: FightSound, point: MapPoint, volume?: number) => void;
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

/** A raider's gear; a raider from an older save has none yet and wears what its seed draws, with the blade it carries. */
const raiderGear = (dog: Dog) =>
	dog.seed === undefined
		? undefined
		: (dog.gear ?? npcRaider(dog.seed, 1).gear).map((item) =>
				!dog.gear && item.slot === "rightHand"
					? { ...item, kind: dog.weapon ?? item.kind }
					: item,
			);

/** What a raider shows: the garments and carried blade of its gear, named as the members' worn items are. */
export function raiderGarments(dog: Dog) {
	const gear = raiderGear(dog);
	return (
		gear &&
		wornGarments({
			width: 0,
			height: 0,
			items: gear.map(({ kind, slot }) => ({ id: kind, kind, at: slot })),
		})
	);
}
