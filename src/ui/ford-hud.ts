import type { PlainMessage, Translator } from "./catalogs/format-message";
import type { Order } from "./component-state";
import { element, icon, path } from "./dom";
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
		rules(): void;
		stance(value: "hold" | "aggressive" | "guard" | "skirmish"): void;
		formation(value: "line" | "loose"): void;
		rally(): void;
		aid(): void;
	},
	roster: readonly { id: number; name: PlainMessage }[],
) {
	const { formatMessage } = translator;
	const root = element("main", "kf-ford");
	const header = element("header", "kf-ford-header");
	const home = element("a", "", formatMessage("combatBack"));
	home.href = "/";
	header.append(element("h1", "", formatMessage("fordTitle")), home);
	const field = element("div", "kf-ford-field");
	canvas.tabIndex = 0;
	canvas.setAttribute("aria-label", formatMessage("fordField"));
	canvas.setAttribute("aria-describedby", "ford-controls");
	const box = element("div", "kf-ford-box");
	box.hidden = true;
	const camera = element("div", "kf-ford-camera");
	const range = element("span");
	camera.append(
		range,
		button("fordZoomOut", () => actions.zoom(210)),
		button("fordZoomIn", () => actions.zoom(-210)),
		button("fordCentre", actions.centre),
	);
	const radial = element("div", "kf-ford-radial");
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

	const controls = element("section", "kf-ford-controls");
	const top = element("div", "kf-ford-control-row");
	const toggle = button("combatPause", actions.pause);
	toggle.classList.add("kf-ford-pause");
	toggle.setAttribute("aria-keyshortcuts", "Space");
	const pace = element("span");
	const automatic = element("input");
	automatic.type = "checkbox";
	automatic.checked = true;
	automatic.addEventListener("change", () =>
		actions.automatic(automatic.checked),
	);
	const automaticLabel = element("label");
	automaticLabel.append(automatic, formatMessage("fordAutomatic"));
	const rulesToggle = button("fordRules", actions.rules);
	rulesToggle.setAttribute("aria-controls", "ford-rules");
	rulesToggle.setAttribute("aria-expanded", "false");
	top.append(
		toggle,
		button("fordSlower", () => actions.speed(-1)),
		pace,
		button("fordFaster", () => actions.speed(1)),
		automaticLabel,
		rulesToggle,
		button("fordRestart", actions.restart),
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
	const company = element("div", "kf-ford-portraits");
	const portraits = roster.map(({ id, name }) => {
		const node = button(name, () => actions.portrait(id));
		node.prepend(
			icon(
				20,
				path("M10 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6M4 17v-2a6 5 0 0 1 12 0v2z"),
			),
		);
		company.append(node);
		return { id, node };
	});
	const group = button("fordCompanyGroup", () => actions.group(1));
	company.prepend(group);
	const ordersRow = element("div", "kf-ford-orders-row");
	ordersRow.append(orders.root, company);
	const status = element("p", "kf-ford-status");
	status.setAttribute("role", "status");
	const guidance = element("p", "kf-ford-guidance");
	const help = element("details", "kf-ford-help");
	help.id = "ford-controls";
	help.append(
		element("summary", "", formatMessage("fordControls")),
		element("p", "", formatMessage("fordControlsUnits")),
		element("p", "", formatMessage("fordControlsCamera")),
	);
	controls.append(top, rules, ordersRow, status, guidance, help);
	root.append(header, field, controls);
	document.body.prepend(root);

	function button(key: PlainMessage, action: () => void) {
		const node = element("button", "", formatMessage(key));
		node.type = "button";
		node.addEventListener("click", action);
		return node;
	}

	function updateText(node: HTMLElement, value: string) {
		if (node.textContent !== value) node.textContent = value;
	}

	return {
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
			selected: ReadonlySet<number>;
			controlled?: number;
			eligible: ReadonlySet<number>;
			finished?: "company" | "raiders" | "draw";
			canAid: boolean;
			canRally: boolean;
			stance: string;
			formation: string;
		}) {
			const { finished, paused, queued } = view;
			const queueSize = String(queued);
			if (status.dataset.queuedOrders !== queueSize)
				status.dataset.queuedOrders = queueSize;
			toggle.disabled = Boolean(finished);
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
						? formatMessage("fordQueued", { count: queueSize })
						: formatMessage(paused ? "fordPaused" : "fordRunning"),
			);
			updateText(
				guidance,
				formatMessage(
					view.aiming
						? view.order === "attack"
							? "fordAimAttack"
							: view.order === "work"
								? "fordAimWork"
								: "fordAimMove"
						: "fordGuidance",
				),
			);
			orders.select(view.order);
			for (const { id, node } of portraits) {
				node.disabled = !view.eligible.has(id);
				node.setAttribute("aria-pressed", String(view.controlled === id));
				node.classList.toggle("kf-ford-selected", view.selected.has(id));
			}
		},
	};
}
