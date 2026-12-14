import { followBiome } from "./follow-biome";
import { type Place, type Point, places } from "./world-plan";

const cache = new Map<number, readonly Place[]>();

/**
 * The plan's places for a seed (M-2245): each follows its biome to where the seed's ring puts it
 * (`followBiome`), so a town of Lanternfell stays in Lanternfell wherever Lanternfell lies. The places of
 * Thistlewake's core, the ford and the market, do not move. Ids are the plan's, so a save keeps them.
 */
export function placesOf(seed: number): readonly Place[] {
	const known = cache.get(seed);
	if (known) return known;
	const moved = places.map((place) => {
		const [x, y] = followBiome(seed, place.x, place.y);
		return { id: place.id, x, y };
	});
	if (cache.size >= 64) cache.clear();
	cache.set(seed, moved);
	return moved;
}

/** The cold lake of Lanternfell and the salt pan of Saltmeadow in the plan (broad-plan.md). */
const planColdLake: Point = [2048, 13825];
const planSaltPan: Point = [17408, -6144];
/** How much of their biome the lake and the pan keep round them, in metres: the lake's rim reaches about 1.6 km. */
const featureClearance = 1800;
/** How far the cold lake keeps from the lantern town, in metres: about as far as in the plan (1.84 km). */
const lakeFromTown = 1800;
const lakes = new Map<number, Point>();
const pans = new Map<number, Point>();

/** Where the cold lake lies for a seed: it follows Lanternfell like the places (M-2245). */
export function coldLakeOf(seed: number): Point {
	let at = lakes.get(seed);
	if (!at) {
		// The lake keeps the plan's distance from the lantern town, so its rim stays clear of the terraces.
		const town = placesOf(seed).find((place) => place.id === "lanternfell");
		at = followBiome(
			seed,
			...planColdLake,
			featureClearance,
			town ? [[town.x, town.y], lakeFromTown] : undefined,
		);
		if (lakes.size >= 64) lakes.clear();
		lakes.set(seed, at);
	}
	return at;
}

/** Where the salt pan lies for a seed: it follows Saltmeadow. */
export function saltPanOf(seed: number): Point {
	let at = pans.get(seed);
	if (!at) {
		at = followBiome(seed, ...planSaltPan, featureClearance);
		if (pans.size >= 64) pans.clear();
		pans.set(seed, at);
	}
	return at;
}
