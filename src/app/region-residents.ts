import type { MapPoint } from "../sim/point";
import {
	createResident,
	lit,
	type Resident,
	stepResident,
} from "../sim/resident";

/** The one resident's seed: it fixes the face, the hair and the starting needs, so a load draws the same person. */
const seed = 4101;

/** What the world shows of a resident: where it is, what it does, and its fire. */
export type ResidentView = {
	x: number;
	y: number;
	heading: number;
	pose: "idle" | "walk" | "work" | "sit" | "lie";
	fire: MapPoint;
	lit: boolean;
	bed: MapPoint;
	doing: Resident["doing"];
	reason: string;
	needs: Resident["needs"];
	seed: number;
};

/**
 * The residents of the region (one, so far): nobody at the controls, each keeping itself warm and rested by the
 * game clock. Nothing is saved yet: a load makes it again from its seed, at the hour the game loads at.
 */
export function regionResidents(deps: {
	hours: () => number;
	site: MapPoint | undefined;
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
			stepResident(resident, hours);
			const moved = Math.hypot(resident.x - last.x, resident.y - last.y) > 1e-4;
			last = { x: resident.x, y: resident.y };
			const pose =
				resident.doing === "sleeping"
					? "lie"
					: resident.doing === "lighting"
						? "work"
						: resident.doing === "toFire" || resident.doing === "toBed" || moved
							? "walk"
							: lit(resident, hours)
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
				needs: { ...resident.needs },
				seed: resident.seed,
			};
		},
	};
}
