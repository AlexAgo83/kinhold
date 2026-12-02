import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { squadHints } from "./squad-hints";
import { type SquadPortrait, squadPortraits } from "./squad-portraits";
import "./squad.css";

type Choice = { id: number; label: string };
const orders = ["rescue", "leave", "share", "take"] as const;

export type SquadView = {
	portraits: readonly SquadPortrait[];
	chronicle: readonly { line: string; cause: string }[];
	hints: readonly { key: string; line: string }[];
	options: readonly (Choice & {
		share: boolean;
		injured: readonly Choice[];
		companions: readonly (Choice & { share: boolean })[];
	})[];
};

export function mountSquadPanel(
	translator: Translator,
	order: (kind: (typeof orders)[number], actor: number, target: number) => void,
) {
	const { formatMessage } = translator;
	const root = element("div", "kf-squad");
	const company = element("section", "kf-combat-panel");
	const heading = element("h2", "", formatMessage("squadTitle"));
	const roster = element("div", "kf-squad-roster");
	const updatePortraits = squadPortraits(translator, roster);
	const hints = squadHints(translator);
	company.append(heading, roster, hints.root);

	const controls = element("div", "kf-squad-orders");
	const actor = element("select");
	const target = element("select");
	const actorLabel = element("label", "", formatMessage("squadActor"));
	const targetLabel = element("label", "", formatMessage("squadTarget"));
	actorLabel.append(actor);
	targetLabel.append(target);
	const actions = element("div", "kf-combat-actions");
	const buttons = orders.map((kind) => {
		const button = element("button", "", formatMessage(`squadOrder_${kind}`));
		button.type = "button";
		button.addEventListener("click", () =>
			order(kind, Number(actor.value), Number(target.value)),
		);
		actions.append(button);
		return { kind, button };
	});
	controls.append(actorLabel, targetLabel, actions);
	company.append(controls);

	const chronicle = element(
		"section",
		"kf-combat-panel kf-combat-journal kf-squad-chronicle",
	);
	const intro = element("p", "", formatMessage("squadChronicleEmpty"));
	const journal = element("ol");
	journal.hidden = true;
	journal.setAttribute("aria-live", "polite");
	chronicle.append(
		element("h2", "", formatMessage("squadChronicle")),
		intro,
		journal,
	);
	root.append(company, chronicle);

	let choices: SquadView["options"] = [];
	let optionsKey: string | undefined;
	let journalLength = 0;
	function fill(select: HTMLSelectElement, entries: readonly Choice[]) {
		const previous = select.value;
		select.replaceChildren(
			...entries.map(({ id, label }) => new Option(label, String(id))),
		);
		if (entries.some(({ id }) => String(id) === previous))
			select.value = previous;
	}
	function updateButtons() {
		const actorChoice = choices.find(({ id }) => id === Number(actor.value));
		const id = Number(target.value);
		const injured = actorChoice?.injured.some((entry) => entry.id === id);
		const companion = actorChoice?.companions.find((entry) => entry.id === id);
		for (const { kind, button } of buttons) {
			button.hidden =
				kind === "rescue" || kind === "leave" ? !injured : !companion;
			button.disabled =
				kind === "take"
					? !companion?.share
					: kind === "share" && !actorChoice?.share;
		}
	}
	function updateTargets() {
		const choice = choices.find(({ id }) => id === Number(actor.value));
		const targets = choice ? [...choice.injured, ...choice.companions] : [];
		fill(target, targets);
		controls.hidden = targets.length === 0 && choices.length < 2;
		target.disabled = targets.length === 0;
		updateButtons();
	}
	actor.addEventListener("change", updateTargets);
	target.addEventListener("change", updateButtons);

	return {
		root,
		reset() {
			journalLength = 0;
			optionsKey = undefined;
			actor.value = "";
			target.value = "";
			journal.replaceChildren();
			journal.hidden = true;
			intro.hidden = false;
			hints.reset();
		},
		update(squad: SquadView) {
			updatePortraits(squad.portraits);
			const key = JSON.stringify(squad.options);
			if (key !== optionsKey) {
				choices = squad.options;
				optionsKey = key;
				fill(actor, choices);
				updateTargets();
			}
			hints.update(squad.hints);
			for (const { line, cause } of squad.chronicle.slice(journalLength)) {
				const item = element("li");
				item.append(element("strong", "", line), element("small", "", cause));
				journal.prepend(item);
			}
			journalLength = squad.chronicle.length;
			journal.hidden = journalLength === 0;
			intro.hidden = journalLength !== 0;
		},
	};
}
