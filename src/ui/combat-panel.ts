import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import "./combat.css";

type Choice = { value: string; label: string };
type PanelOptions = {
	stance(value: string): void;
	formation(value: string): void;
	focus(value: string): void;
	deploy(prepared: boolean): void;
	preset(protectedStart: boolean): void;
	toggle(): void;
	reset(seed: number): void;
	rally(): void;
};

export function mountCombatPanel(
	canvas: HTMLCanvasElement,
	{ formatMessage }: Translator,
	orders: PanelOptions,
	squad: HTMLElement,
) {
	const root = element("main", "kf-combat");
	const header = element("header", "kf-combat-header");
	const title = element("h1", "", formatMessage("combatTitle"));
	const back = element("a", "", formatMessage("combatBack"));
	back.href = "/";
	header.append(title, back);

	const layout = element("div", "kf-combat-layout");
	const field = element("section", "kf-combat-field");
	const legend = element("div", "kf-combat-legend");
	const terrain = element(
		"span",
		"kf-combat-rise",
		formatMessage("combatRise"),
	);
	legend.append(
		element("span", "kf-combat-company", formatMessage("combatCompany")),
		element("span", "kf-combat-raiders", formatMessage("combatRaiders")),
		terrain,
	);
	canvas.setAttribute("aria-label", formatMessage("combatField"));
	const report = element("p", "kf-combat-impact");
	report.setAttribute("aria-live", "polite");
	field.append(legend, canvas, report);

	const controls = element("section", "kf-combat-panel");
	controls.append(element("h2", "", formatMessage("combatOrders")));
	const fields = element("div", "kf-combat-fields");
	function select(label: PlainMessage, change: (value: string) => void) {
		const input = element("select");
		const field = element("label", "", formatMessage(label));
		input.addEventListener("change", () => change(input.value));
		field.append(input);
		fields.append(field);
		return input;
	}
	const deployment = select("combatDeployment", (value) =>
		orders.deploy(value === "rise"),
	);
	const preset = select("failurePreset", (value) =>
		orders.preset(value === "firstTime"),
	);
	const stance = select("combatStance", orders.stance);
	const formation = select("combatFormation", orders.formation);
	const focus = select("combatFocus", orders.focus);
	const seed = element("input");
	seed.type = "number";
	seed.min = "0";
	seed.max = "4294967295";
	seed.step = "1";
	seed.required = true;
	const seedLabel = element("label", "", formatMessage("combatSeed"));
	seedLabel.append(seed);
	const form = element("form", "kf-combat-seed");
	const replay = button("combatReplay", undefined);
	replay.type = "submit";
	form.addEventListener("submit", (event) => {
		event.preventDefault();
		if (seed.reportValidity()) orders.reset(seed.valueAsNumber);
	});
	form.append(seedLabel, replay);

	const presetNote = element(
		"p",
		"kf-combat-forecast",
		formatMessage("failureProtectionNote"),
	);
	presetNote.id = "world-preset-note";
	preset.setAttribute("aria-describedby", presetNote.id);
	const stanceNote = element("p", "kf-combat-forecast");
	const stanceNotes: Record<string, PlainMessage> = {
		aggressive: "combatAggressiveNote",
		hold: "combatHoldNote",
		guard: "combatGuardNote",
		skirmish: "combatSkirmishNote",
	};
	stance.setAttribute("aria-describedby", "combat-stance-note");
	stanceNote.id = "combat-stance-note";
	const forecast = element("p", "kf-combat-forecast");
	const status = element("p", "kf-combat-status");
	status.setAttribute("role", "status");
	const actions = element("div", "kf-combat-actions");
	const toggle = button("combatStart", orders.toggle);
	const rally = button("combatRally", orders.rally);
	actions.append(toggle, rally);
	controls.append(
		fields,
		presetNote,
		stanceNote,
		forecast,
		form,
		actions,
		status,
	);
	layout.append(field, controls);

	const chronicle = element("section", "kf-combat-panel kf-combat-journal");
	chronicle.append(element("h2", "", formatMessage("combatJournal")));
	const journal = element("ol");
	const intro = element("p", "", formatMessage("combatJournalEmpty"));
	chronicle.append(intro, journal);
	root.append(header, layout, squad, chronicle);
	document.body.prepend(root);

	function button(key: PlainMessage, action: (() => void) | undefined) {
		const control = element("button", "", formatMessage(key));
		control.type = "button";
		if (action) control.addEventListener("click", action);
		return control;
	}

	function options(input: HTMLSelectElement, choices: readonly Choice[]) {
		if (
			input.options.length === choices.length &&
			choices.every(
				(choice, index) =>
					choice.value === input.options[index]?.value &&
					choice.label === input.options[index]?.text,
			)
		)
			return;
		input.replaceChildren(
			...choices.map(({ value, label }) => new Option(label, value)),
		);
	}

	function setText(node: HTMLElement, value: string) {
		if (node.textContent !== value) node.textContent = value;
	}

	options(deployment, [
		{ value: "rise", label: formatMessage("combatOnRise") },
		{ value: "road", label: formatMessage("combatOnRoad") },
	]);
	options(preset, [
		{ value: "firstTime", label: formatMessage("failureFirstTime") },
		{ value: "standard", label: formatMessage("failureStandard") },
	]);
	options(stance, [
		{ value: "hold", label: formatMessage("combatHold") },
		{ value: "aggressive", label: formatMessage("combatAggressive") },
		{ value: "guard", label: formatMessage("combatGuard") },
		{ value: "skirmish", label: formatMessage("combatSkirmish") },
	]);
	options(formation, [
		{ value: "line", label: formatMessage("combatLine") },
		{ value: "loose", label: formatMessage("combatLoose") },
	]);

	return {
		reset(prepared: boolean, value: number, firstTime: boolean) {
			preset.value = firstTime ? "firstTime" : "standard";
			presetNote.hidden = !firstTime;
			deployment.value = prepared ? "rise" : "road";
			seed.value = String(value);
			journal.replaceChildren();
			intro.hidden = false;
			report.textContent = "";
		},
		log(entries: readonly string[], impact: string | undefined) {
			for (const entry of entries) journal.prepend(element("li", "", entry));
			if (entries.length) intro.hidden = true;
			if (impact) setText(report, impact);
		},
		update(view: {
			camp: boolean;
			stance: string;
			formation: string;
			focus: string;
			targets: readonly Choice[];
			forecast: string;
			status: string;
			toggle: PlainMessage;
			ready: boolean;
			finished: boolean;
			canRally: boolean;
		}) {
			stance.value = view.stance;
			setText(
				stanceNote,
				formatMessage(stanceNotes[view.stance] ?? "combatHoldNote"),
			);
			formation.value = view.formation;
			options(focus, [
				{ value: "", label: formatMessage("combatNoFocus") },
				...view.targets,
			]);
			focus.value = view.focus;
			setText(forecast, view.forecast);
			setText(status, view.status);
			setText(toggle, formatMessage(view.toggle));
			deployment.disabled = !view.ready;
			preset.disabled = !view.ready;
			terrain.classList.toggle("kf-combat-camp", view.camp);
			setText(
				terrain,
				formatMessage(view.camp ? "failureRaiderCamp" : "combatRise"),
			);
			toggle.disabled = view.finished;
			stance.disabled = view.finished;
			formation.disabled = view.finished;
			focus.disabled = view.finished;
			rally.disabled = !view.canRally;
		},
	};
}
