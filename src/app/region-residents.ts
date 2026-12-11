import {
	bushRegrowth,
	grows,
	type LootContainer,
	type LootPiece,
} from "../../content/region-loot";
import type { MapPoint } from "../sim/point";
import {
	lit,
	type Plant,
	type Resident,
	type ResidentView,
	type ResidentWorld,
} from "../sim/resident";
import { createCamp, stepCamp } from "../sim/resident-camp";
import { farFrom } from "../sim/resident-model";
import { restoreCamp, snapshotCamp } from "../sim/resident-save";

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
): ResidentWorld {
	const plantOf = (box: LootContainer): Plant => ({
		id: box.id,
		kind: box.kind === "herbs" ? "herbs" : "berries",
		at: { x: start.x + box.offset.x, y: start.y + box.offset.y },
	});
	return {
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
 * by the game clock, saved with the game, followed in coarse steps when far from the company and left as a body when
 * dead. `size` is how many the camp holds (one to five); a load keeps the size it was saved with.
 */
export function regionResidents(deps: {
	hours: () => number;
	site: MapPoint | undefined;
	world?: ResidentWorld;
	/** How many residents a new camp holds, drawn from the world seed by the game; one by default. */
	size?: number;
	/** What a save kept of them (a list, or the one resident of an older save), if anything; what makes no sense is ignored. */
	saved?: unknown;
	savedOlder?: unknown;
	/** Where the company stands: a resident is out of sight when it is far from it. */
	company?: () => MapPoint | undefined;
	/** A resident died: where it fell and what it leaves, once, and its place in the camp. */
	died?: (at: MapPoint, items: LootPiece[], index: number) => void;
}) {
	const camp =
		restoreCamp(deps.saved, deps.savedOlder) ??
		(deps.site
			? createCamp(seed, deps.site, deps.hours(), deps.size ?? 1)
			: undefined);
	const residents = camp?.residents ?? [];
	const resident = residents[0];
	let last = resident ? { x: resident.x, y: resident.y } : undefined;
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
	return {
		/** What a save keeps of the camp: every resident. */
		snapshot: () => (camp ? snapshotCamp(camp) : undefined),
		/** Brings the camp up to the clock and says how to draw its first resident; none if the region had no spot. */
		frame(): ResidentView | undefined {
			if (!camp || !resident || !last) return undefined;
			const hours = deps.hours();
			stepCamp(camp, hours, deps.world, far(hours));
			for (const body of residents)
				if (body.dead && !body.dead.laid) {
					body.dead.laid = true;
					deps.died?.({ x: body.x, y: body.y }, leftBehind(body), body.index);
				}
			const moved = Math.hypot(resident.x - last.x, resident.y - last.y) > 1e-4;
			last = { x: resident.x, y: resident.y };
			const working = [
				"lighting",
				"cooking",
				"foraging",
				"gathering",
				"treating",
			];
			const pose = resident.dead
				? "lie"
				: resident.doing === "sleeping"
					? "lie"
					: resident.doing === "toFire" ||
							resident.doing === "toBed" ||
							resident.doing === "fleeing" ||
							moved
						? "walk"
						: working.includes(resident.doing)
							? "work"
							: resident.doing === "eating" || lit(resident, hours)
								? "sit"
								: "idle";
			return {
				x: resident.x,
				y: resident.y,
				heading: resident.heading,
				pose,
				fire: resident.fireAt,
				lit: lit(resident, hours),
				bed: resident.bedAt,
				doing: resident.doing,
				reason: resident.reason,
				needs: { ...resident.profile.needs, warmth: resident.warmth },
				pack: { ...resident.pack },
				hurt: resident.profile.wounds.some(
					({ healsAt, bleeding }) => bleeding || healsAt > hours,
				),
				dead: resident.dead !== undefined,
				seed: resident.seed,
			};
		},
	};
}
