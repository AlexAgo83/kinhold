import { button as designButton } from "./button";
import type { PlainMessage, Translator } from "./catalogs/format-message";
import type { Order } from "./component-state";
import { element } from "./dom";
import type { mountFerryPanel } from "./ferry-panel";
import { fordCompany } from "./ford-company";
import type { FordPreferences } from "./ford-preferences";
import { fordSettings } from "./ford-settings";
import "./ford-map.css";
import "./ford.css";
import { orderBar } from "./order-bar";

type Point = { x: number; y: number };

export function mountFordHud(
	canvas: HTMLCanvasElement,
	translator: Translator,
	actions: {
		pause(): void;
		speed(amount: number): void;
		zoom(amount: number): void;
		centre(): void;
		restart(): void;
		order(order: Order): void;
		portrait(id: number): void;
		group(number: number): void;
		automatic(enabled: boolean): void;
		language(): void;
		settings(): void;
		rules(): void;
		stance(value: "hold" | "aggressive" | "guard" | "skirmish"): void;
		formation(value: "line" | "loose"): void;
		rally(): void;
		aid(): void;
	},
	size: number,
	scenario: ReturnType<typeof mountFerryPanel>,
	preferences: FordPreferences,
	previous?: HTMLElement,
	playtest?: { build: string; privacy(): void; finish(): void },
) {
	const { formatMessage } = translator;
	const root = element("main", "kf-ford");
	const header = element("header", "kf-ford-header");
	const home = element("a", "", formatMessage("combatBack"));
	home.href = "/";
	const settings = fordSettings(
		translator,
		preferences,
		actions.language,
		actions.automatic,
		scenario.showHints,
		actions.settings,
		playtest?.privacy,
	);
	const links = element("div", "kf-ford-control-row");
	if (playtest) {
		links.append(
			element(
				"span",
				"",
				formatMessage("version", { version: playtest.build }),
			),
			button("playtestFinish", playtest.finish),
		);
	} else links.append(home);
	links.append(settings.trigger);
	header.append(element("h1", "", formatMessage("fordTitle")), links);
	const field = element("div", "kf-ford-field");
	canvas.tabIndex = 0;
	canvas.setAttribute("aria-label", formatMessage("fordField"));
	canvas.setAttribute("aria-describedby", "ford-controls");
	const box = element("div", "kf-ford-box");
	box.hidden = true;
	const camera = element("div", "kf-ford-camera kf-paper");
	const range = element("span");
	camera.append(
		range,
		button("fordZoomOut", () => actions.zoom(210)),
		button("fordZoomIn", () => actions.zoom(-210)),
		button("fordCentre", actions.centre),
	);
	const radial = element("div", "kf-ford-radial kf-paper");
	radial.setAttribute("role", "group");
	radial.setAttribute("aria-label", formatMessage("fordRadial"));
	radial.hidden = true;
	const aid = button("fordAid", actions.aid);
	const rally = button("combatRally", actions.rally);
	radial.append(aid, rally);
	const failure = element(
		"p",
		"kf-ford-failure",
		formatMessage("fordUnavailable"),
	);
	failure.hidden = true;
	field.append(canvas, camera, box, radial, failure);

	const controls = element("section", "kf-ford-controls kf-paper");
	const top = element("div", "kf-ford-control-row");
	const toggle = button("combatPause", actions.pause);
	toggle.classList.add("kf-ford-pause", "kf-btn--primary");
	toggle.setAttribute("aria-keyshortcuts", "Space");
	const pace = element("span");
	const rulesToggle = button("fordRules", actions.rules);
	rulesToggle.setAttribute("aria-controls", "ford-rules");
	rulesToggle.setAttribute("aria-expanded", "false");
	top.append(
		toggle,
		button("fordSlower", () => actions.speed(-1)),
		pace,
		button("fordFaster", () => actions.speed(1)),
		rulesToggle,
	);

	const rules = element("div", "kf-ford-control-row");
	rules.id = "ford-rules";
	rules.hidden = true;
	const stance = element("select");
	const stances = [
		["hold", "combatHold"],
		["aggressive", "combatAggressive"],
		["guard", "combatGuard"],
		["skirmish", "combatSkirmish"],
	] as const;
	for (const [value, key] of stances)
		stance.add(new Option(formatMessage(key), value));
	stance.addEventListener("change", () => {
		const choice = stances.find(([value]) => value === stance.value);
		if (choice) actions.stance(choice[0]);
	});
	const stanceLabel = element("label", "", formatMessage("combatStance"));
	stanceLabel.append(stance);
	const formation = element("select");
	const formations = [
		["line", "combatLine"],
		["loose", "combatLoose"],
	] as const;
	for (const [value, key] of formations)
		formation.add(new Option(formatMessage(key), value));
	formation.addEventListener("change", () => {
		const choice = formations.find(([value]) => value === formation.value);
		if (choice) actions.formation(choice[0]);
	});
	const formationLabel = element("label", "", formatMessage("combatFormation"));
	formationLabel.append(formation);
	rules.append(stanceLabel, formationLabel);

	const orders = orderBar(translator, "move", actions.order);
	const company = fordCompany(translator, size, actions.portrait, () =>
		actions.group(1),
	);
	const pauseDetails = element(
		"div",
		"kf-ford-control-row kf-ford-pause-details",
	);
	const seed = element("p");
	pauseDetails.append(seed, button("fordRestart", actions.restart));
	const status = element("p", "kf-ford-status");
	status.setAttribute("role", "status");
	const guidance = element("p", "kf-ford-guidance");
	guidance.hidden = true;
	const help = element("details", "kf-ford-help");
	help.id = "ford-controls";
	help.append(
		element("summary", "", formatMessage("fordControls")),
		element("p", "", formatMessage("fordGuidance")),
		element("p", "", formatMessage("fordControlsUnits")),
		element("p", "", formatMessage("fordControlsCamera")),
	);
	controls.append(
		top,
		rules,
		orders.root,
		status,
		guidance,
		pauseDetails,
		help,
	);
	const play = element("div", "kf-ford-play");
	play.append(field, controls);
	const side = element("aside", "kf-ford-side");
	const companyLabel = button("squadTitle", () => {
		company.root.scrollIntoView({ block: "nearest" });
		company.root.focus({ preventScroll: true });
	});
	scenario.shortcuts.prepend(companyLabel);
	const discovery = element("div", "kf-ford-discovery");
	discovery.append(scenario.shortcuts, scenario.speech);
	side.append(scenario.chronicle, scenario.journey, company.root);

	root.append(
		header,
		scenario.arrival,
		discovery,
		play,
		side,
		scenario.toast,
		settings.dialog,
	);
	if (previous) previous.replaceWith(root);
	else document.body.prepend(root);

	function button(key: PlainMessage, action: () => void) {
		return designButton(translator, { label: key, onPress: action }).control;
	}

	function updateText(node: HTMLElement, value: string) {
		if (node.textContent !== value) node.textContent = value;
	}

	return {
		root,
		company,
		highlightCompany(show: boolean) {
			companyLabel.classList.toggle("kf-ford-highlight", show);
		},
		settings: settings.open,
		fail() {
			failure.hidden = false;
		},
		box(start?: Point, end?: Point) {
			box.hidden = !start || !end;
			if (!start || !end) return;
			box.style.left = `${Math.min(start.x, end.x)}px`;
			box.style.top = `${Math.min(start.y, end.y)}px`;
			box.style.width = `${Math.abs(start.x - end.x)}px`;
			box.style.height = `${Math.abs(start.y - end.y)}px`;
		},
		rules(open: boolean) {
			rules.hidden = !open;
			rulesToggle.setAttribute("aria-expanded", String(open));
		},
		radial(open: boolean) {
			radial.hidden = !open;
		},
		range(command: boolean) {
			updateText(
				range,
				formatMessage(command ? "fordCommandRange" : "fordFieldRange"),
			);
		},
		update(view: {
			paused: boolean;
			speed: number;
			queued: number;
			order: Order;
			aiming: boolean;
			seed: number;
			finished?: "company" | "raiders" | "draw";
			canAid: boolean;
			canRally: boolean;
			stance: string;
			formation: string;
		}) {
			const { finished, paused, queued } = view;
			const queueSize = String(queued);
			pauseDetails.hidden = !paused;
			updateText(seed, formatMessage("fordSeed", { seed: String(view.seed) }));
			if (status.dataset.queuedOrders !== queueSize)
				status.dataset.queuedOrders = queueSize;

			aid.disabled = !view.canAid;
			rally.disabled = !view.canRally;
			stance.value = view.stance;
			formation.value = view.formation;
			updateText(
				toggle,
				formatMessage(paused ? "combatResume" : "combatPause"),
			);
			updateText(
				pace,
				formatMessage("fordPace", {
					speed: new Intl.NumberFormat(document.documentElement.lang).format(
						view.speed,
					),
				}),
			);
			updateText(
				status,
				finished
					? formatMessage(
							finished === "company"
								? "combatWon"
								: finished === "raiders"
									? "combatLost"
									: "combatDraw",
						)
					: paused && queued
						? formatMessage("fordQueued", { count: queued })
						: formatMessage(paused ? "fordPaused" : "fordRunning"),
			);
			guidance.hidden = !view.aiming;
			if (view.aiming)
				updateText(
					guidance,
					formatMessage(
						view.order === "attack"
							? "fordAimAttack"
							: view.order === "work"
								? "fordAimWork"
								: "fordAimMove",
					),
				);
			orders.select(view.order);
		},
	};
}
