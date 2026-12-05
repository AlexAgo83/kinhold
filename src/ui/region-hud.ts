import type { PlainMessage, Translator } from "./catalogs/format-message";
import type { MindState } from "./component-state";
import { element, icon, path } from "./dom";
import { fieldHud } from "./field-hud";
import { orderBar } from "./order-bar";
import {
	fieldJournal,
	hudPanel,
	type JournalEntry,
	performancePanel,
	waypointOverlay,
} from "./region-hud-panels";
import "./region-hud.css";
import "./hud-bar.css";
import { type UpdateControls, updateNotice } from "./update-notice";

type Speed = 0 | 1 | 2 | 3;
type Order = Parameters<Parameters<typeof orderBar>[1]>[0];
type ChestAction = "open" | "search" | "carry" | "examine";
type Point = JournalEntry["point"];

const mindLabels = {
	calm: "hudCalm",
	shaken: "hudShaken",
	breaking: "hudBreaking",
} as const satisfies Record<MindState, PlainMessage>;
const tasks = {
	idle: "hudIdle",
	move: "hudMoving",
	run: "hudRunning",
	gather: "hudSeekingWood",
	work: "hudGoingToWork",
	wait: "hudWaiting",
	gathering: "hudGathering",
	working: "hudWorking",
} as const;

export function mountRegionHud(
	canvas: HTMLCanvasElement,
	translator: Translator,
	name: string | undefined,
	actions: {
		speed(speed: Speed): void;
		pause(): void;
		attach(): void;
		centre(): void;
		north(): void;
		menu(): void;
		order(order: Order): void;
		select(add: boolean, double: boolean): void;
		go(point: Point): void;
		interact(action: ChestAction): void;
	},
	updates?: UpdateControls,
	previous?: HTMLElement,
) {
	const { formatMessage } = translator;
	const hud = fieldHud(canvas, translator, "regionField");
	hud.root.classList.add("kf-region");
	const button = (label: PlainMessage, press: () => void) => {
		const control = hud.button(label, press);
		control.classList.add("kf-btn");
		return control;
	};
	const clock = element("p", "kf-base-clock");
	const date = element("div", "kf-hud-date");
	date.append(clock, element("span", "", formatMessage("hudSeason")));
	hud.time.classList.add("kf-hud-panel", "kf-paper");
	const timeControls = element("div", "kf-hud-speeds");
	timeControls.setAttribute("role", "group");
	timeControls.setAttribute("aria-label", formatMessage("settingsSpeed"));
	let speed: Speed = 1;
	function step(delta: number) {
		actions.speed(((speed + delta + 4) % 4) as Speed);
	}
	const previousSpeed = button("settingsLeftChevron", () => step(-1));
	const nextSpeed = button("settingsRightChevron", () => step(1));
	for (const [control, key] of [
		[previousSpeed, "settingsPrevious"],
		[nextSpeed, "settingsNext"],
	] as const)
		control.setAttribute(
			"aria-label",
			formatMessage(key, { label: formatMessage("settingsSpeed") }),
		);
	const segments = (
		["hudPauseMark", "hudSpeedOne", "hudSpeedTwo", "hudSpeedThree"] as const
	).map((label, index) => {
		const control = button(label, () => {
			if (index === 0) actions.pause();
			else actions.speed(index as Speed);
		});
		control.setAttribute(
			"aria-keyshortcuts",
			index === 0 ? "0 Space" : `F${index}`,
		);
		control.title =
			index === 0
				? formatMessage("combatPause")
				: formatMessage("shortcutHint", { key: `F${index}` });
		return control;
	});
	timeControls.append(previousSpeed, ...segments, nextSpeed);
	timeControls.addEventListener("keydown", (event) => {
		if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
		event.preventDefault();
		step(event.key === "ArrowRight" ? 1 : -1);
	});
	const update = updateNotice(translator, updates, false);
	hud.time.append(date, timeControls, update.root);

	// One bar: camera mode, recentre, compass, then the menu that holds save, settings and quit.
	const camera = element("div", "kf-hud-bar kf-paper");
	const modes = element("div", "kf-hud-bar__group");
	modes.setAttribute("role", "group");
	modes.setAttribute("aria-label", formatMessage("hudCamera"));
	const follow = button("hudFollow", () => {
		if (!attached) actions.attach();
	});
	follow.prepend(
		icon(
			18,
			path("M10 3v3m0 8v3M3 10h3m8 0h3m-7-2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"),
		),
	);
	const free = button("hudFree", () => {
		if (attached) actions.attach();
	});
	free.prepend(
		icon(
			18,
			path(
				"M10 3v14M3 10h14M10 3 8 5m2-2 2 2m-2 12-2-2m2 2 2-2M3 10l2-2m-2 2 2 2m12-2-2-2m2 2-2 2",
			),
		),
	);
	const shortcut = element("kbd", "kf-key");
	modes.append(follow, free, shortcut);
	const centre = button("fordCentre", actions.centre);
	centre.replaceChildren(
		icon(
			20,
			path(
				"M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm0 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
			),
		),
	);
	centre.setAttribute("aria-label", formatMessage("fordCentre"));
	centre.title = formatMessage("hudKeyHint", {
		label: formatMessage("fordCentre"),
		key: formatMessage("hudHomeKey"),
	});
	centre.setAttribute("aria-keyshortcuts", "Home");
	const north = button("hudNorth", actions.north);
	const needle = icon(26, path("m10 2 3 8H7Z"), path("m10 18 3-8H7Z"));
	needle.classList.add("kf-hud-needle");
	north.replaceChildren(needle);
	north.setAttribute("aria-label", formatMessage("hudNorth"));
	north.title = formatMessage("hudNorth");
	const menu = button("baseMenu", actions.menu);
	menu.prepend(icon(18, path("M3 6h14M3 10h14M3 14h14")));
	menu.append(element("kbd", "kf-key", formatMessage("hudEscapeKey")));
	menu.setAttribute("aria-haspopup", "dialog");
	menu.setAttribute("aria-keyshortcuts", "Escape");
	const rule = () => element("span", "kf-hud-bar__rule");
	hud.controls.classList.add("kf-hud-panel", "kf-paper");
	camera.append(modes, rule(), centre, north, rule(), menu);
	let attached = false;
	let compass = Number.NaN;
	const performance = performancePanel(translator);
	hud.top.prepend(camera);
	hud.top.append(performance.root);

	const bottom = element("div", "kf-region-bottom");
	const roster = element("div", "kf-hud-roster");
	const portrait = hud.portrait(
		name ?? formatMessage("varn"),
		"var(--action)",
		actions.select,
	);
	roster.append(portrait.root);
	const orders = orderBar(translator, actions.order);
	const instruction = element(
		"p",
		"kf-region-instruction kf-paper",
		formatMessage("regionAimMove"),
	);
	instruction.setAttribute("role", "status");
	const journal = fieldJournal(translator, actions.go);
	bottom.append(instruction, roster, orders.root, journal.root);
	const waypoints = waypointOverlay(translator);
	hud.root.append(waypoints.root, bottom);

	const context = hudPanel("kf-hud-context", "top");
	context.hidden = true;
	context.setAttribute("aria-label", formatMessage("hudChest"));
	context.append(element("h2", "", formatMessage("hudChest")));
	const contextButtons = (
		[
			["open", "hudOpen"],
			["search", "hudSearch"],
			["carry", "hudCarry"],
			["examine", "hudExamine"],
		] as const
	).map(([action, key], index) => {
		const control = button(key, () => {
			closeContext();
			actions.interact(action);
		});
		control.classList.add("kf-hud-row");
		control.style.setProperty("--row-delay", `${index * 60}ms`);
		if (action === "open")
			control.append(element("small", "", formatMessage("hudDefaultAction")));
		return control;
	});
	context.append(...contextButtons);
	hud.root.append(context);
	function closeContext(focus = true) {
		if (context.hidden) return false;
		context.hidden = true;
		if (focus) canvas.focus({ preventScroll: true });
		return true;
	}
	hud.root.addEventListener(
		"pointerdown",
		(event) => {
			if (event.target instanceof Node && !context.contains(event.target))
				closeContext(false);
		},
		true,
	);
	function showContext(point: Point) {
		context.hidden = false;
		const scale = Number(getComputedStyle(context).zoom) || 1;
		const maxX = innerWidth / scale - context.offsetWidth;
		const maxY = innerHeight / scale - context.offsetHeight;
		context.style.left = `${Math.max(0, Math.min(point.x / scale, maxX))}px`;
		context.style.top = `${Math.max(0, Math.min(point.y / scale, maxY))}px`;
		contextButtons[0]?.focus({ preventScroll: true });
	}
	const chest = button("hudChest", () => {
		if (chestMarker) showContext(chestMarker);
	});
	chest.classList.add("kf-hud-chest");
	hud.root.append(chest);
	let chestMarker: (Point & { visible: boolean }) | undefined;

	if (previous) previous.replaceWith(hud.root);
	else document.body.append(hud.root);

	let clockLabel = "";
	let statsLabel = "";
	let controlLabel = "";
	let bindingLabel = "";
	return {
		root: hud.root,
		box: hud.box,
		showContext,
		showControls() {
			hud.controls.hidden = false;
			hud.controls.querySelector("button")?.focus();
		},
		closePanel() {
			if (closeContext()) return true;
			if (hud.controls.hidden) return false;
			hud.controls.hidden = true;
			canvas.focus({ preventScroll: true });
			return true;
		},
		journal: journal.update,
		waypoints: waypoints.update,
		performance: performance.update,
		chest(point: typeof chestMarker) {
			chestMarker = point;
			chest.hidden =
				!point?.visible ||
				point.x < 0 ||
				point.y < 0 ||
				point.x >= canvas.clientWidth ||
				point.y >= canvas.clientHeight;
			if (!point || chest.hidden) return;
			chest.style.left = `${point.x}px`;
			chest.style.top = `${point.y}px`;
		},
		clock(time: { day: number; hour: number }, elapsed: number, now: number) {
			hud.time.dataset.clockSample = JSON.stringify({ elapsed, now });
			const label = `${time.day}:${time.hour}`;
			if (label === clockLabel) return;
			clockLabel = label;
			clock.dataset.day = String(time.day);
			clock.dataset.hour = String(time.hour);
			clock.textContent = formatMessage("menuSavedOn", time);
		},
		update(state: {
			speed: Speed;
			selected: boolean;
			attached: boolean;
			aiming: boolean;
			order: Order;
			binding: string;
			yaw: number;
			stats: { mind: MindState; health: number; task: keyof typeof tasks };
		}) {
			speed = state.speed;
			const { stats, selected } = state;
			if (Number.isNaN(compass)) compass = state.yaw;
			// Unwrapped so the eased needle never spins the long way past south.
			const turn = Math.atan2(
				Math.sin(state.yaw - compass),
				Math.cos(state.yaw - compass),
			);
			if (Math.abs(turn) > 0.002 || !needle.style.rotate) {
				compass += turn;
				needle.style.rotate = `${-compass}rad`;
			}
			const label = `${selected}:${stats.mind}:${stats.health}:${stats.task}`;
			if (label !== statsLabel) {
				statsLabel = label;
				portrait.update(selected, {
					...stats,
					label: formatMessage(mindLabels[stats.mind]),
					task: formatMessage(tasks[stats.task]),
				});
			}
			if (state.binding !== bindingLabel) {
				bindingLabel = state.binding;
				shortcut.textContent = state.binding.replace(/^(Key|Digit)/, "");
				for (const [control, label] of [
					[follow, "hudFollow"],
					[free, "hudFree"],
				] as const) {
					control.setAttribute("aria-keyshortcuts", shortcut.textContent);
					control.title = formatMessage("hudKeyHint", {
						label: formatMessage(label),
						key: shortcut.textContent,
					});
				}
			}
			const controls = `${speed}:${state.attached}:${state.order}:${selected}:${state.aiming}`;
			if (controls === controlLabel) return;
			controlLabel = controls;
			update.allow(speed === 0);
			for (const [index, control] of segments.entries())
				control.setAttribute("aria-pressed", String(speed === index));
			segments[0]?.setAttribute(
				"aria-label",
				formatMessage(speed === 0 ? "combatResume" : "combatPause"),
			);
			attached = state.attached;
			follow.setAttribute("aria-pressed", String(attached));
			free.setAttribute("aria-pressed", String(!attached));
			orders.select(state.order, selected);
			instruction.hidden = !state.aiming;
		},
		fail() {
			hud.root.append(
				element("p", "kf-base-error", formatMessage("regionUnavailable")),
			);
		},
	};
}
