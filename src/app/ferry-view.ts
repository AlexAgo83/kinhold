import { type FerryGoal, openingSteps } from "../sim/ferry-goals";
import type { FerryEvent, FerrySnapshot } from "../sim/ferry-survivors";
import { TICKS_PER_HOUR } from "../sim/ford-simulation";
import type { Translator } from "../ui/catalogs/format-message";
import { squadName, squadNarration } from "./squad-narration";

export function ferryView(
	{ formatMessage, locale }: Translator,
	view: FerrySnapshot,
	openingHidden: boolean,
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
			helper: formatMessage(
				squadName(event.kind === "wound" ? event.actor : 2),
			),
		};
		return {
			line: formatMessage(`ferryLine_${event.kind}`, values),
			cause: formatMessage(`ferryCause_${event.kind}`, values),
		};
	};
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
	const urgent = view.goals.open.find(
		({ kind }) => kind === "raid" || kind === "pack",
	);
	const pending = openingHidden ? [] : view.goals.pending;
	const activeGoals =
		pending.length && !view.choice
			? view.goals.open.filter(
					({ kind }) =>
						kind === "raid" ||
						kind === "pack" ||
						kind === "care" ||
						kind === "food",
				)
			: view.goals.open;
	const decision = view.choiceSite
		? view.goals.pending.find(({ kind }) => kind === "choice")
		: undefined;
	const marker = urgent ?? decision ?? pending[0] ?? activeGoals[0];
	function displayGoal(kind: FerryGoal["kind"], complete = false) {
		return {
			label: formatMessage(`ferryGoal_${kind}`),
			cause: formatMessage(`ferryWhy_${kind}`),
			current: marker?.kind === kind,
			complete,
		};
	}
	return {
		marker: marker && {
			point: marker.point,
			label: formatMessage(`ferryGoal_${marker.kind}`),
		},
		opening: pending.length
			? openingSteps.map((kind) =>
					displayGoal(kind, view.completed.includes(kind)),
				)
			: [],
		goals: activeGoals.map(({ kind }) => displayGoal(kind)),
		rations: formatMessage("ferryRations", { food: view.food, day: view.day }),
		reputation: formatMessage("ferryReputation", {
			standing: formatMessage(
				view.reputation > 0
					? "ferryWelcome"
					: view.reputation < 0
						? "ferryWary"
						: "ferryUnknown",
			),
		}),
		choice: view.choiceSite !== undefined,
		events: chronicle.map(({ entry }) => entry),
		current: chronicle.length > 1 ? chronicle.at(-1)?.entry : undefined,
	};
}
