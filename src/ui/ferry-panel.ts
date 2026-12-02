import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";

type Entry = { line: string; cause: string };

export function mountFerryPanel(
	{ formatMessage }: Translator,
	actions: { objective(): void; choose(value: "help" | "rob"): void },
) {
	const root = element("section", "kf-ferry");
	const heading = element("h2", "", formatMessage("ferryTitle"));
	const stats = element("div", "kf-ferry-stats");
	const rations = element("p");
	const reputation = element("p");
	stats.append(rations, reputation);
	const current = element("p", "kf-ferry-current");
	current.setAttribute("aria-live", "polite");
	const cause = element("p", "kf-ferry-cause");
	const guidance = element("p");
	const actionRow = element("div", "kf-ford-control-row");
	const objective = button("ferryBuild", actions.objective);
	const help = button("ferryHelp", () => actions.choose("help"));
	const rob = button("ferryRob", () => actions.choose("rob"));
	const hints = element("input");
	hints.type = "checkbox";
	hints.checked = true;
	hints.addEventListener("change", () => {
		guidance.hidden = !hints.checked;
	});
	const label = element("label");
	label.append(hints, formatMessage("ferryHints"));
	actionRow.append(objective, help, rob, label);
	const notes = element("details", "kf-ferry-notes");
	const entries = element("ol");
	notes.append(
		element("summary", "", formatMessage("ferryChronicle")),
		entries,
	);
	const fieldNotes = element("details", "kf-ferry-notes");
	const hintsList = element("ul");
	fieldNotes.append(
		element("summary", "", formatMessage("ferryFieldNotes")),
		hintsList,
	);
	root.append(
		heading,
		stats,
		current,
		cause,
		guidance,
		actionRow,
		notes,
		fieldNotes,
	);
	const seenHints = new Set<string>();
	let previousEntries: readonly Entry[] = [];

	function button(key: PlainMessage, click: () => void) {
		const node = element("button", "", formatMessage(key));
		node.type = "button";
		node.addEventListener("click", click);
		return node;
	}

	function set(node: HTMLElement, text: string) {
		if (node.textContent !== text) node.textContent = text;
	}

	return {
		root,
		update(view: {
			rations: string;
			reputation: string;
			current?: Entry;
			events: readonly Entry[];
			guidance?: string;
			objective?: string;
			choice: boolean;
		}) {
			set(rations, view.rations);
			set(reputation, view.reputation);
			set(current, view.current?.line ?? "");
			set(cause, view.current?.cause ?? "");
			set(guidance, view.guidance ?? "");
			if (view.events.length === 1 && previousEntries.length > 1) {
				seenHints.clear();
				hintsList.replaceChildren();
			}
			if (view.guidance && !seenHints.has(view.guidance)) {
				seenHints.add(view.guidance);
				hintsList.append(element("li", "", view.guidance));
			}
			objective.hidden = !view.objective;
			set(objective, view.objective ?? "");
			help.hidden = rob.hidden = !view.choice;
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
					...view.events.map(({ line, cause }) => {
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
