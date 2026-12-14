import { type Place, places } from "./world/world-plan";

/** What the company knows of a place: nothing, a name it has heard, or a visit. */
type PlaceState = "unknown" | "heard" | "visited";

/** How near a member must come to a place for it to count as visited. */
export const visitReach = 60;

/**
 * The places the company has heard of from the start, by reputation: the three nearest the start beyond the baked
 * square. A constant of the plan, the same for every seed.
 */
export const heardAtStart: readonly Place["id"][] = [
	"furrow-market",
	"dust-teeth-camps",
	"lanternfell",
];

/** What a save keeps of the places: the ids heard and the ids visited. */
export type PlacesSave = { heard: string[]; visited: string[] };

export type PlaceStates = Map<Place["id"], PlaceState>;

export function createPlaceStates(): PlaceStates {
	const states: PlaceStates = new Map();
	for (const { id } of places)
		states.set(id, heardAtStart.includes(id) ? "heard" : "unknown");
	return states;
}

/**
 * Marks the places within reach of a member as visited, and returns the ones that were not visited before. `at` is
 * where the places lie: the seed's (seed-places.ts), the plan's by default.
 */
export function visitPlaces(
	states: PlaceStates,
	x: number,
	y: number,
	at: readonly Place[] = places,
): Place[] {
	const reached: Place[] = [];
	for (const place of at) {
		if (states.get(place.id) === "visited") continue;
		const dx = place.x - x;
		const dy = place.y - y;
		if (dx * dx + dy * dy > visitReach * visitReach) continue;
		states.set(place.id, "visited");
		reached.push(place);
	}
	return reached;
}

export function placesToSave(states: PlaceStates): PlacesSave {
	const save: PlacesSave = { heard: [], visited: [] };
	for (const [id, state] of states) {
		if (state === "heard") save.heard.push(id);
		if (state === "visited") save.visited.push(id);
	}
	return save;
}

/** The states a save kept; ids the plan does not know are dropped and a damaged field gives the start states. */
export function placesFromSave(saved: unknown): PlaceStates {
	const states = createPlaceStates();
	const { heard, visited } = (saved ?? {}) as Partial<PlacesSave>;
	const known = (id: unknown): id is string =>
		typeof id === "string" && states.has(id);
	if (Array.isArray(heard))
		for (const id of heard) if (known(id)) states.set(id, "heard");
	if (Array.isArray(visited))
		for (const id of visited) if (known(id)) states.set(id, "visited");
	return states;
}
