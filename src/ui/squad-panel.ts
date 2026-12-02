import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { squadHints } from "./squad-hints";
import { type SquadPortrait, squadPortraits } from "./squad-portraits";
import "./squad.css";

type Choice = { id: number; label: string };
const orders = [
	"rescue",
	"leave",
	"share",
	"take",
	"bandage",
	"splint",
	"treat",
	"fitHook",
] as const;
type SquadOrder = (typeof orders)[number];

export type SquadView = {
	portraits: readonly SquadPortrait[];
	chronicle: readonly { line: string; cause: string }[];
	hints: readonly { key: string; line: string }[];
	day: number;
	waiting: boolean;
	escapees: readonly Choice[];
	options: readonly (Choice & {
		share: boolean;
		injured: readonly (Choice & { captured: boolean })[];
		care: readonly (Choice & { orders: readonly SquadOrder[] })[];
		companions: readonly (Choice & { share: boolean })[];
	})[];
};

export function mountSquadPanel(
	translator: Translator,
	actionsFor: {
		order(kind: SquadOrder, actor: number, target: number): void;
		wait(): void;
		escape(id: number): void;
	},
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
			actionsFor.order(kind, Number(actor.value), Number(target.value)),
		);
		actions.append(button);
		return { kind, button };
	});
	controls.append(actorLabel, targetLabel, actions);
	company.append(controls);

	const aftermath = element("div", "kf-squad-orders");
	const day = element("span");
	const wait = element("button", "", formatMessage("failureWait"));
	wait.type = "button";
	wait.addEventListener("click", actionsFor.wait);
	const escapeActions = element("div", "kf-combat-actions");
	aftermath.append(day, wait, escapeActions);
	company.append(aftermath);
	let escapeKey: string | undefined;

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
		const injured = actorChoice?.injured.find((entry) => entry.id === id);
		const companion = actorChoice?.companions.find((entry) => entry.id === id);
		const care = actorChoice?.care.find((entry) => entry.id === id);
		for (const { kind, button } of buttons) {
			button.hidden =
				kind === "rescue" || kind === "leave"
					? !injured
					: kind === "share" || kind === "take"
						? !companion
						: !care?.orders.includes(kind);
			button.disabled =
				kind === "take"
					? !companion?.share
					: kind === "share" && !actorChoice?.share;
			if (kind === "rescue") {
				button.textContent = formatMessage(
					injured?.captured ? "failureRaid" : "squadOrder_rescue",
				);
			}
		}
	}
	function updateTargets() {
		const choice = choices.find(({ id }) => id === Number(actor.value));
		const targets = choice
			? [
					...new Map(
						[...choice.injured, ...choice.care, ...choice.companions].map(
							(entry) => [entry.id, entry],
						),
					).values(),
				]
			: [];
		fill(target, targets);
		controls.hidden = !choices.some(
			({ injured, companions, care }) =>
				injured.length || companions.length || care.length,
		);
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
			aftermath.hidden = squad.day === 1 && !squad.waiting;
			wait.hidden = !squad.waiting;
			const dayText = formatMessage("failureDay", { day: String(squad.day) });
			if (day.textContent !== dayText) day.textContent = dayText;
			const keyForEscape = JSON.stringify(squad.escapees);
			if (keyForEscape !== escapeKey) {
				escapeKey = keyForEscape;
				escapeActions.replaceChildren(
					...squad.escapees.map(({ id, label }) => {
						const button = element(
							"button",
							"",
							formatMessage("failureEscape", { name: label }),
						);
						button.type = "button";
						button.addEventListener("click", () => actionsFor.escape(id));
						return button;
					}),
				);
			}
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
