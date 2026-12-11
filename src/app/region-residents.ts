import {
	bushRegrowth,
	grows,
	type LootContainer,
} from "../../content/region-loot";
import type { MapPoint } from "../sim/point";
import {
	barren,
	createResident,
	lit,
	type Plant,
	type ResidentView,
	type ResidentWorld,
	stepResident,
} from "../sim/resident";

/** The one resident's seed: it fixes the face, the hair and the starting needs, so a load draws the same person. */
const seed = 4101;

/**
 * The plants of the region as the resident sees them: the bushes and herb patches lying in the loot, ripe while they
 * still hold their crop. It picks one clean as a member would; the loot session then grows it back after a day, and
 * the player and the resident share the same bushes.
 */
export function lootPlants(
	containers: LootContainer[],
	start: MapPoint,
): ResidentWorld {
	const plantOf = (box: LootContainer): Plant => ({
		id: box.id,
		kind: box.kind === "herbs" ? "herbs" : "berries",
		at: { x: start.x + box.offset.x, y: start.y + box.offset.y },
	});
	return {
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

/**
 * The residents of the region (one, so far): nobody at the controls, each keeping itself warm, fed and rested by the
 * game clock. Nothing is saved yet: a load makes it again from its seed, at the hour the game loads at.
 */
export function regionResidents(deps: {
	hours: () => number;
	site: MapPoint | undefined;
	world?: ResidentWorld;
}) {
	const resident = deps.site
		? createResident(seed, deps.site, deps.hours())
		: undefined;
	let last = resident ? { x: resident.x, y: resident.y } : undefined;
	return {
		/** Brings it up to the clock and says how to draw it; none if the region had no spot for it. */
		frame(): ResidentView | undefined {
			if (!resident || !last) return undefined;
			const hours = deps.hours();
			stepResident(resident, hours, deps.world ?? barren);
			const moved = Math.hypot(resident.x - last.x, resident.y - last.y) > 1e-4;
			last = { x: resident.x, y: resident.y };
			const working = [
				"lighting",
				"cooking",
				"foraging",
				"gathering",
				"treating",
			];
			const pose =
				resident.doing === "sleeping"
					? "lie"
					: resident.doing === "toFire" || resident.doing === "toBed" || moved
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
				seed: resident.seed,
			};
		},
	};
}
