import {
	bushRegrowth,
	grows,
	type LootContainer,
	type LootPiece,
} from "../../content/region-loot";
import type { Dog } from "../sim/pack";
import type { MapPoint } from "../sim/point";
import {
	lit,
	type Plant,
	type Resident,
	type ResidentView,
	type ResidentWorld,
} from "../sim/resident";
import type { Camp } from "../sim/resident-camp";
import {
	type CampEvent,
	createCamp,
	huntingDeer,
	stepCamp,
} from "../sim/resident-camp";
import { huntReach } from "../sim/resident-hunt";
import { chilly, farFrom, hungry, starving } from "../sim/resident-model";
import { restoreCamp, snapshotCamp } from "../sim/resident-save";
import type { InspectedResident } from "../ui/resident-card";

/** The camp's seed: with the world seed it fixes the faces, the hair and the starting needs, so a load draws the same people. */
const seed = 4101;

/**
 * The plants of the region as the resident sees them: the bushes and herb patches lying in the loot, ripe while they
 * still hold their crop. It picks one clean as a member would; the loot session then grows it back after a day, and
 * the player and the resident share the same bushes.
 */
export function lootPlants(
	containers: LootContainer[],
	start: MapPoint,
	hostiles: () => MapPoint[] = () => [],
	hunting?: ResidentWorld["hunting"],
	/** Water depth over the ground, in metres: residents swim where it is deep. */
	depth?: (x: number, y: number) => number,
): ResidentWorld {
	const plantOf = (box: LootContainer): Plant => ({
		id: box.id,
		kind: box.kind === "herbs" ? "herbs" : "berries",
		at: { x: start.x + box.offset.x, y: start.y + box.offset.y },
	});
	return {
		hunting,
		depth,
		threats: (from, reach) =>
			hostiles().filter(
				(spot) => Math.hypot(spot.x - from.x, spot.y - from.y) <= reach,
			),
		ripe: (from, reach) =>
			containers
				.filter((box) => grows(box) && box.inventory.items.length > 0)
				.map(plantOf)
				.filter(({ at }) => Math.hypot(at.x - from.x, at.y - from.y) <= reach),
		pick(id, hours) {
			const box = containers.find((entry) => entry.id === id);
			if (!box || !grows(box)) return 0;
			const handfuls = box.inventory.items.length;
			box.inventory = { ...box.inventory, items: [] };
			if (handfuls > 0) box.regrowsAt = hours + bushRegrowth;
			return handfuls;
		},
	};
}

/** The index a resident's body carries in the loot, where a pack dog's would: no dog has it, so nothing reacts. */
export const residentBody = 9000;

/** What a resident leaves where it fell: what it carries, and the clothes it wears, to be searched as a raider's body. */
export function leftBehind(resident: Resident): LootPiece[] {
	const many = (kind: string, number: number) =>
		Array.from({ length: Math.floor(number) }, () => kind);
	const { berries, herbs, rations } = resident.pack;
	return [
		...many("berries", berries),
		...many("herbs", herbs),
		...many("rations", rations),
		{ kind: "shirt", slot: "under" },
		{ kind: "braies", slot: "legs" },
		{ kind: "ridingBoots", slot: "feet" },
	];
}

/**
 * The residents of the region, a camp round one fire: nobody at the controls, each keeping itself warm, fed and rested
 * by the game clock, saved with the game, followed without hostile checks when far from the company and left as a body when
 * dead. `size` is how many the camp holds (one to five); a load keeps the size it was saved with.
 */
export function regionResidents(deps: {
	hours: () => number;
	site: MapPoint | undefined;
	world?: ResidentWorld;
	/** How many residents a new camp holds, drawn from the world seed by the game; one by default. */
	size?: number;
	/** A camp already built, for people who are not the company's own camp (the history's settlements); it wins over the saved one. */
	camp?: Camp;
	/** The saved camp and the optional resident from older saves. */
	saved?: unknown;
	savedOlder?: unknown;
	/** Where the company stands: a resident is out of sight when it is far from it. */
	company?: () => MapPoint | undefined;
	/** A resident died: where it fell and what it leaves, once, its place in the camp and its name's index. */
	died?: (
		at: MapPoint,
		items: LootPiece[],
		index: number,
		name: number,
		cause: "hunger" | "wounds",
	) => void;
	/** A resident starts starving: its name's index, told once until it eats. */
	starving?: (name: number) => void;
	changed?: (event: CampEvent, fire: MapPoint) => void;
}) {
	const camp =
		deps.camp ??
		restoreCamp(deps.saved, deps.savedOlder) ??
		(deps.site
			? createCamp(seed, deps.site, deps.hours(), deps.size ?? 1)
			: undefined);
	const residents = camp?.residents ?? [];
	const resident = residents[0];
	/** Where each resident stood at the last frame, to tell whether it moved. */
	const last = new Map<number, MapPoint>(
		residents.map((body) => [body.index, { x: body.x, y: body.y }]),
	);
	/** The residents already told as starving, so the journal hears each one once until it has eaten. */
	const told = new Set<number>();
	/** Whether the camp is out of sight: far from the company, or the clock has run a long way since it was followed. */
	const far = (hours: number) => {
		if (!resident) return false;
		const at = deps.company?.();
		return (
			hours - resident.clock > 1 ||
			(at !== undefined &&
				Math.hypot(resident.x - at.x, resident.y - at.y) > farFrom)
		);
	};
	const viewOf = (
		body: Resident,
		hours: number,
		role: ResidentView["role"],
		stock: ResidentView["stock"],
	): ResidentView => {
		const before = last.get(body.index) ?? { x: body.x, y: body.y };
		const moved = Math.hypot(body.x - before.x, body.y - before.y) > 1e-4;
		last.set(body.index, { x: body.x, y: body.y });
		const working = [
			"lighting",
			"cooking",
			"foraging",
			"gathering",
			"treating",
		];
		const pose = body.dead
			? "lie"
			: body.doing === "sleeping"
				? "lie"
				: body.doing === "toFire" ||
						body.doing === "toBed" ||
						body.doing === "fleeing" ||
						moved
					? "walk"
					: working.includes(body.doing)
						? "work"
						: body.doing === "eating" || lit(body, hours)
							? "sit"
							: "idle";
		return {
			x: body.x,
			y: body.y,
			heading: body.heading,
			pose,
			fire: body.fireAt,
			lit: lit(body, hours),
			bed: body.bedAt,
			doing: body.doing,
			reason: body.reason,
			needs: { ...body.profile.needs, warmth: body.warmth },
			pack: { ...body.pack },
			role,
			stock,
			hurt: body.profile.wounds.some(
				({ healsAt, bleeding }) => bleeding || healsAt > hours,
			),
			dead: body.dead !== undefined,
			seed: body.seed,
			name: body.name,
			index: body.index,
		};
	};
	return {
		/** What a save keeps of the camp, including its stock and roles. */
		snapshot: () => (camp ? snapshotCamp(camp) : undefined),
		huntingDeer: (deer: Dog) => !!camp && huntingDeer(camp, deer),
		keepsDeer: (deer: Dog) =>
			!!camp &&
			!!resident &&
			deer.kind === "deer" &&
			((camp.residents.some((body) => !body.dead) &&
				Math.hypot(deer.x - resident.fireAt.x, deer.y - resident.fireAt.y) <=
					huntReach) ||
				huntingDeer(camp, deer)),
		/** Brings the camp up to the clock and reports events. */
		step() {
			if (!camp || !resident) return;
			const hours = deps.hours();
			stepCamp(camp, hours, deps.world, far(hours), (event) =>
				deps.changed?.(event, resident.fireAt),
			);
			for (const body of residents) {
				if (body.dead && !body.dead.laid) {
					body.dead.laid = true;
					deps.died?.(
						{ x: body.x, y: body.y },
						leftBehind(body),
						body.index,
						body.name,
						body.dead.cause,
					);
				}
				const isStarving = !body.dead && body.profile.needs.hunger < starving;
				if (isStarving && !told.has(body.index)) {
					told.add(body.index);
					deps.starving?.(body.name);
				} else if (!isStarving && body.profile.needs.hunger >= hungry)
					told.delete(body.index);
			}
		},
		/** The residents as drawn after the last simulation step. */
		views(): ResidentView[] {
			if (!camp) return [];
			const hours = deps.hours();
			const stock = { ...camp.stock };
			return residents.map((body, at) =>
				viewOf(body, hours, camp.roles[at], stock),
			);
		},
		frames(): ResidentView[] {
			this.step();
			return this.views();
		},
		/** The first resident's view, for what looks at one only. */
		frame(): ResidentView | undefined {
			return this.frames()[0];
		},
	};
}

/** What the resident card shows of a view: the resident's name, what it does and its needs. */
export const inspectedResident = (view: ResidentView): InspectedResident => ({
	index: view.index,
	name: view.name,
	doing: view.doing,
	role: view.role,
	stock: view.stock,
	cold: view.needs.warmth < chilly,
	hunger: view.needs.hunger,
	fatigue: view.needs.fatigue,
	morale: view.needs.morale,
});
