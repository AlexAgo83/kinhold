import { button } from "./button";
import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { panel } from "./panel";

type Entry = { line: string; cause: string };

export function mountFerryPanel(
	translator: Translator,
	actions: { objective(): void; choose(value: "help" | "rob"): void },
) {
	const { formatMessage } = translator;
	const stats = element("div", "kf-ferry-stats");
	const rations = element("p");
	const reputation = element("p");
	stats.append(rations, reputation);
	const speech = element("p", "kf-ferry-speech");
	speech.setAttribute("aria-live", "polite");
	const actionRow = element("div", "kf-ford-control-row");
	const objective = button(translator, {
		label: "ferryBuild",
		primary: true,
		onPress: actions.objective,
	});
	const help = button(translator, {
		label: "ferryHelp",
		onPress: () => actions.choose("help"),
	});
	const rob = button(translator, {
		label: "ferryRob",
		onPress: () => actions.choose("rob"),
	});
	actionRow.append(objective.root, help.root, rob.root);
	const journey = panel(translator, {
		dismissible: false,
		title: "ferryTitle",
		rows: [stats, speech, actionRow],
	});
	journey.open();

	const entries = element("ol", "kf-ferry-entries");
	const fieldNotes = element("details", "kf-ferry-notes");
	const hintsList = element("ul");
	fieldNotes.append(
		element("summary", "", formatMessage("ferryFieldNotes")),
		hintsList,
	);
	const chronicle = panel(translator, {
		dismissible: false,
		title: "ferryChronicle",
		rows: [entries, fieldNotes],
	});
	chronicle.open();

	const toast = element("div", "kf-ford-toast kf-paper");
	const current = element("p", "kf-ferry-current");
	const cause = element("p", "kf-ferry-cause");
	const copy = element("div");
	copy.setAttribute("aria-live", "polite");
	copy.append(current, cause);
	const dismiss = button(translator, {
		label: "fordDismissEvent",
		onPress: () => {
			toast.hidden = true;
		},
	});
	toast.append(copy, dismiss.root);
	toast.hidden = true;
	let notesLength = 0;
	let previousEntries: readonly Entry[] = [];
	let currentEvent: Entry | undefined;
	let guidance: string | undefined;

	function set(node: HTMLElement, text: string) {
		if (node.textContent !== text) node.textContent = text;
	}

	function showHints(enabled: boolean) {
		speech.hidden = !enabled || !guidance;
	}

	return {
		journey: journey.root,
		chronicle: chronicle.root,
		toast,
		showHints,
		reset() {
			notesLength = 0;
			hintsList.replaceChildren();
			previousEntries = [];
			currentEvent = undefined;
		},
		update(
			view: {
				rations: string;
				reputation: string;
				current?: Entry;
				events: readonly Entry[];
				guidance?: string;
				notes: readonly string[];
				objective?: string;
				choice: boolean;
			},
			hintsEnabled: boolean,
		) {
			set(rations, view.rations);
			set(reputation, view.reputation);
			if (
				view.current &&
				(currentEvent?.line !== view.current.line ||
					currentEvent?.cause !== view.current.cause)
			) {
				currentEvent = view.current;
				set(current, view.current.line);
				set(cause, view.current.cause);
				toast.hidden = false;
			}
			guidance = view.guidance;
			set(speech, guidance ?? "");
			showHints(hintsEnabled);
			for (const note of view.notes.slice(notesLength))
				hintsList.append(element("li", "", note));
			notesLength = view.notes.length;
			objective.root.hidden = !view.objective;
			set(objective.control, view.objective ?? "");
			help.root.hidden = rob.root.hidden = !view.choice;
			if (
				previousEntries.length !== view.events.length ||
				previousEntries.some(
					(entry, index) =>
						entry.line !== view.events[index]?.line ||
						entry.cause !== view.events[index]?.cause,
				)
			) {
				previousEntries = view.events;
				entries.replaceChildren(
					...view.events.toReversed().map(({ line, cause }) => {
						const item = element("li");
						item.append(
							element("p", "", line),
							element("p", "kf-ferry-cause", cause),
						);
						return item;
					}),
				);
			}
		},
	};
}
