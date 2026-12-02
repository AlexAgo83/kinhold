import { button } from "./button";
import type { Translator } from "./catalogs/format-message";
import { element, uiId } from "./dom";
import { panel } from "./panel";

type Entry = { line: string; cause: string };
type Suggestion = {
	label: string;
	cause: string;
	current: boolean;
	complete: boolean;
};

export function mountFerryPanel(
	translator: Translator,
	actions: {
		dismissArrival(): void;
		toggleOpening(): void;
		toggleChronicle(): void;
		choose(value: "help" | "rob"): void;
	},
) {
	const { formatMessage } = translator;
	const arrivalTitle = element("h2", "", formatMessage("ferryArrivalTitle"));
	arrivalTitle.id = uiId();
	const arrival = element("section", "kf-ferry-arrival kf-paper");
	arrival.setAttribute("aria-labelledby", arrivalTitle.id);
	const closeArrival = button(translator, {
		label: "ferryArrivalDismiss",
		onPress: actions.dismissArrival,
	}).root;
	arrival.append(
		arrivalTitle,
		element("p", "", formatMessage("ferryArrival")),
		closeArrival,
	);

	const chronicleButton = button(translator, {
		label: "ferryChronicle",
		onPress: actions.toggleChronicle,
	}).control;
	const shortcuts = element("div", "kf-ford-control-row");
	shortcuts.append(chronicleButton);
	const speech = element("p", "kf-ferry-speech");
	speech.setAttribute("aria-live", "polite");
	speech.setAttribute("aria-atomic", "true");
	const rations = element("p");
	const reputation = element("p");
	const stats = element("div", "kf-ferry-stats");
	stats.append(rations, reputation);
	const decision = element("div", "kf-ferry-decision");
	const actionRow = element("div", "kf-ford-control-row");
	for (const value of ["help", "rob"] as const) {
		actionRow.append(
			button(translator, {
				label: value === "help" ? "ferryHelp" : "ferryRob",
				onPress: () => actions.choose(value),
			}).root,
		);
	}
	decision.append(
		element("p", "", formatMessage("ferryChoicePrompt")),
		actionRow,
	);
	const openingToggle = button(translator, {
		label: "ferrySuggestions",
		onPress: actions.toggleOpening,
	});
	const opening = suggestionList("ferrySuggestions");
	const valley = suggestionList("ferryValley");
	const journey = panel(translator, {
		dismissible: false,
		title: "ferryTitle",
		rows: [stats, decision, opening.root, openingToggle.root, valley.root],
	});
	journey.open();

	const entries = element("ol", "kf-ferry-entries");
	const chronicle = panel(translator, {
		dismissible: false,
		title: "ferryChronicle",
		rows: [entries],
	});
	chronicle.open();
	chronicle.root.id = uiId();
	chronicleButton.setAttribute("aria-controls", chronicle.root.id);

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
	let previousEntries: readonly Entry[] = [];
	let currentEvent: Entry | undefined;
	let guidance: string | undefined;

	function set(node: HTMLElement, value: string) {
		if (node.textContent !== value) node.textContent = value;
	}

	function suggestionList(title: "ferrySuggestions" | "ferryValley") {
		const root = element("section", "kf-ferry-suggestions");
		const heading = element("h3", "", formatMessage(title));
		const list = element("ul");
		heading.id = uiId();
		list.setAttribute("aria-labelledby", heading.id);
		root.append(heading, list);
		let previous = "";
		return {
			root,
			update(goals: readonly Suggestion[]) {
				root.hidden = goals.length === 0;
				const key = JSON.stringify(goals);
				if (key === previous) return;
				previous = key;
				list.replaceChildren(
					...goals.map((goal) => {
						const item = element("li");
						if (goal.current) item.setAttribute("aria-current", "true");
						const label = element("strong", "", goal.label);
						item.append(label);
						if (goal.complete)
							item.append(
								element("small", "kf-ferry-cause", formatMessage("ferryDone")),
							);
						else item.append(element("small", "kf-ferry-cause", goal.cause));
						item.classList.toggle("is-complete", goal.complete);
						return item;
					}),
				);
			},
		};
	}

	function showHints(enabled: boolean) {
		speech.hidden = !enabled || !guidance;
	}

	return {
		arrival,
		journey: journey.root,
		chronicle: chronicle.root,
		chronicleButton,
		shortcuts,
		speech,
		toast,
		showHints,
		reset() {
			previousEntries = [];
			currentEvent = undefined;
			toast.hidden = true;
		},
		update(
			view: {
				rations: string;
				reputation: string;
				current?: Entry;
				events: readonly Entry[];
				guidance?: string;
				opening: readonly Suggestion[];
				goals: readonly Suggestion[];
				arrived: boolean;
				openingHidden: boolean;
				showOpeningToggle: boolean;
				chronicleOpen: boolean;
				unread: number;
				highlightChronicle: boolean;
				choice: boolean;
			},
			hintsEnabled: boolean,
		) {
			set(rations, view.rations);
			set(reputation, view.reputation);
			arrival.hidden = !view.arrived;
			chronicle.root.hidden = !view.chronicleOpen;
			chronicleButton.setAttribute("aria-expanded", String(view.chronicleOpen));
			const chronicleLabel = formatMessage("ferryChronicle");
			set(
				chronicleButton,
				view.unread
					? `${chronicleLabel} · ${formatMessage("fordUnread", { count: view.unread })}`
					: chronicleLabel,
			);
			chronicleButton.classList.toggle(
				"kf-ford-highlight",
				hintsEnabled && view.highlightChronicle,
			);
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
			opening.update(view.opening);
			valley.update(view.goals);
			openingToggle.root.hidden = !view.showOpeningToggle;
			set(
				openingToggle.control,
				formatMessage(view.openingHidden ? "ferryRestore" : "ferrySkip"),
			);
			decision.hidden = !view.choice;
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
