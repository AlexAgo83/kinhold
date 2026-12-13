import type { FieldEvent } from "../sim/field-orders";
import type { MapPoint } from "../sim/point";
import type { JournalEntry } from "../ui/region-hud-panels";
import { messages } from "./region-messages";

/** Messages that raise the alert flag: a feral pack or bandits have seen the company. */
const alerts = new Set(["hudEventPackSeen", "hudEventBanditsSeen"]);

/** Lines the journal screen remembers. */
const HISTORY = 200;

/** The journal: the last three happenings feed the corner panel, the last 200 the journal screen. A field event also sounds. */
export function regionJournal(
	time: () => { day: number; hour: number },
	show: (events: readonly JournalEntry[]) => void,
	sound: (event: FieldEvent, point: MapPoint) => void,
	searched: (point: MapPoint) => void,
	changed: (history: readonly JournalEntry[]) => void = () => {},
) {
	const events: JournalEntry[] = [];
	const history: JournalEntry[] = [];
	function journal(
		message: JournalEntry["message"],
		point: MapPoint,
		who?: JournalEntry["who"],
	) {
		const entry: JournalEntry = {
			...time(),
			message,
			point,
			alert: typeof message === "string" && alerts.has(message),
		};
		if (who) entry.who = who;
		events.unshift(entry);
		if (events.length > 3) events.pop();
		history.unshift(entry);
		if (history.length > HISTORY) history.pop();
		show(events);
		changed(history);
	}
	function record(event: FieldEvent, point: MapPoint) {
		journal(messages[event], point);
		sound(event, point);
		if (event === "search") searched(point);
	}
	return { events, history, journal, record };
}
