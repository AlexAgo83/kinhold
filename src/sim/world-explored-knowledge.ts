import type { Place } from "./world/world-plan";
import {
	createExplored,
	type Explored,
	type ExploredSave,
	exploredFromSave,
	exploredToSave,
	markExplored,
} from "./world-explored";
import {
	createPlaceStates,
	type PlaceStates,
	type PlacesSave,
	placesFromSave,
	placesToSave,
	visitPlaces,
} from "./world-places";

/** What the company knows of the Broad: the tiles it has walked and the places it has heard of or visited. */
export type WorldKnowledge = { explored: Explored; places: PlaceStates };

/** What a save keeps of it; older saves have none and start with the start states. */
export type WorldKnowledgeSave = { explored: ExploredSave; places: PlacesSave };

export function createKnowledge(): WorldKnowledge {
	return { explored: createExplored(), places: createPlaceStates() };
}

/** A member stands at a point of the plan frame: the tiles it walks are marked, and the places it reaches are visited. */
export function walkTo(
	knowledge: WorldKnowledge,
	x: number,
	y: number,
	at?: readonly Place[],
): Place[] {
	markExplored(knowledge.explored, x, y);
	return visitPlaces(knowledge.places, x, y, at);
}

export function knowledgeToSave(knowledge: WorldKnowledge): WorldKnowledgeSave {
	return {
		explored: exploredToSave(knowledge.explored),
		places: placesToSave(knowledge.places),
	};
}

export function knowledgeFromSave(saved: unknown): WorldKnowledge {
	const { explored, places } = (saved ?? {}) as Partial<WorldKnowledgeSave>;
	return {
		explored: exploredFromSave(explored) ?? createExplored(),
		places: placesFromSave(places),
	};
}
