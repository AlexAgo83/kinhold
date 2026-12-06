import type { FieldEvent } from "../sim/field-orders";
import type { MapPoint } from "../sim/point";
import type { JournalEntry } from "../ui/region-hud-panels";
import { messages } from "./region-messages";

/** The journal of the last three happenings: each one is shown, and a field event also sounds. */
export function regionJournal(
	hour: () => number,
	show: (events: readonly JournalEntry[]) => void,
	sound: (event: FieldEvent, point: MapPoint) => void,
	searched: (point: MapPoint) => void,
) {
	const events: JournalEntry[] = [];
	function journal(message: JournalEntry["message"], point: MapPoint) {
		events.unshift({ hour: hour(), message, point });
		if (events.length > 3) events.pop();
		show(events);
	}
	function record(event: FieldEvent, point: MapPoint) {
		journal(messages[event], point);
		sound(event, point);
		if (event === "search") searched(point);
	}
	return { events, journal, record };
}
