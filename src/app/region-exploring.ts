import type { MapPoint } from "../sim/point";
import type { Place } from "../sim/world/world-plan";
import {
	createKnowledge,
	knowledgeFromSave,
	knowledgeToSave,
	type WorldKnowledgeSave,
	walkTo,
} from "../sim/world-explored-knowledge";
import type { PlainMessage } from "../ui/catalogs/format-message";
import type { JournalEntry } from "../ui/region-hud-panels";

/** The catalog name of each place of the plan. */
export const placeNames = {
	lanternfell: "worldPlaceLanternfell",
	"furrow-market": "worldPlaceFurrowMarket",
	"salt-post": "worldPlaceSaltPost",
	"the-close": "worldPlaceTheClose",
	"prisers-hideout": "worldPlacePrisersHideout",
	"dust-teeth-camps": "worldPlaceDustTeethCamps",
	"thistlewake-ford": "worldPlaceThistlewakeFord",
} as const satisfies Record<Place["id"], PlainMessage>;

/**
 * What the company has walked of the Broad and which places it has reached. Only the company counts, standing members
 * only: the resident by its fire explores nothing. A new place reached is a journal line.
 */
export function regionExploring(session: {
	saved: unknown;
	/** The plan-frame positions of the members who stand and can walk. */
	walkers: () => readonly MapPoint[];
	journal: (message: JournalEntry["message"], point: MapPoint) => void;
	/** Where the places lie for the world's seed (seed-places.ts); the plan's places if not given. */
	places?: readonly Place[];
}) {
	const knowledge = session.saved
		? knowledgeFromSave(session.saved)
		: createKnowledge();
	return {
		knowledge,
		/** Called every frame: marks what the members walk, which costs a handful of integer operations each. */
		frame() {
			for (const at of session.walkers())
				for (const place of walkTo(knowledge, at.x, at.y, session.places))
					session.journal(
						(msg) =>
							msg("hudEventPlaceVisited", {
								place: msg(placeNames[place.id as keyof typeof placeNames]),
							}),
						{ x: place.x, y: place.y },
					);
		},
		snapshot: (): WorldKnowledgeSave => knowledgeToSave(knowledge),
	};
}
