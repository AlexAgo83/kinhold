import { resourceFields } from "../world/resource-fields";
import { type Region, type RunOptions, runRegion, wholeMap } from "./camp";

/** The history of a whole world: a thousand years, the founding bands and the room for camps tuned to the time budget. */
export const worldYears = 1000;
const worldOptions = { first: 20, limit: 60 };

/** Lives the whole map from `seed` for `years`, reporting every `every` steps (the caller owns the clock). */
export function runWorld(
	seed: number,
	years: number = worldYears,
	progress: Pick<RunOptions, "onProgress" | "every"> = {},
): Region {
	return runRegion(seed, resourceFields(seed), wholeMap, years, {
		...worldOptions,
		...progress,
	});
}
