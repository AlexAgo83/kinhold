import type { FerryEvent, FerrySnapshot } from "../sim/ferry-survivors";
import { TICKS_PER_HOUR } from "../sim/ford-simulation";
import type { Translator } from "../ui/catalogs/format-message";
import { squadName, squadNarration } from "./squad-narration";

const objectives = {
	fire: "ferryBuild",
	wound: "ferryBandage",
	night: "ferryReturn",
	rule: "ferryGuard",
	hamlet: "ferryGoVillage",
	wages: "ferryCheckWages",
	toll: "ferryGoToll",
	choice: undefined,
	settled: undefined,
} as const;

export function ferryView(
	{ formatMessage, locale }: Translator,
	view: FerrySnapshot,
) {
	const displayEvent = (event: FerryEvent) => {
		const raid = "raid" in event ? event.raid : undefined;
		const target =
			raid?.target ?? ("target" in event ? event.target : undefined);
		const values = {
			food: "food" in event ? event.food : "",
			eaten: "eaten" in event ? event.eaten : "",
			needed: "needed" in event ? event.needed : "",
			wolves: "wolves" in event ? event.wolves : "",
			stock: raid ? raid.visibleFood : "",
			hunger: raid ? Math.round((raid.hunger / 24) * 100) : "",
			distance: raid ? raid.distance : "",
			site: target ?? "",
			hours:
				event.kind === "raidWarning"
					? (event.starts - event.tick) / TICKS_PER_HOUR
					: "",
			threat:
				event.kind === "relief"
					? formatMessage(
							event.threat === "raid" ? "ferryRaidEnded" : "ferryPackEnded",
						)
					: "",
			patient: formatMessage(squadName(1)),
			helper: formatMessage(squadName(2)),
		};
		return {
			line: formatMessage(`ferryLine_${event.kind}`, values),
			cause: formatMessage(`ferryCause_${event.kind}`, values),
		};
	};
	const objective = objectives[view.stage];
	const events = view.events.map((event) => ({
		entry: displayEvent(event),
		tick: event.tick,
	}));
	const chronicle = [
		...events,
		...view.memories.chronicle.map((memory) => ({
			entry: squadNarration({ formatMessage, locale }, memory),
			tick: memory.kind === "refusal" ? memory.tick : memory.memory.tick,
		})),
	].sort((a, b) => a.tick - b.tick);
	return {
		objective:
			objective && (view.stage !== "night" || !view.threat)
				? formatMessage(objective)
				: undefined,
		guide: view.threat
			? (`ferryGuide_${view.threat}` as const)
			: view.stage === "settled"
				? undefined
				: (`ferryGuide_${view.stage}` as const),
		rations: formatMessage("ferryRations", {
			food: view.food,
			day: view.day,
		}),
		reputation: formatMessage("ferryReputation", {
			standing: formatMessage(
				view.reputation > 0
					? "ferryWelcome"
					: view.reputation < 0
						? "ferryWary"
						: "ferryUnknown",
			),
		}),
		choice: view.stage === "choice",
		events: chronicle.map(({ entry }) => entry),
		current: chronicle.at(-1)?.entry,
	};
}
