import type { PlainMessage, Translator } from "./catalogs/format-message";
import { combatFloats } from "./combat-floats";
import type { MindState } from "./component-state";
import { element, icon, path } from "./dom";
import { fieldHud } from "./field-hud";
import { type LootAction, type LootMarker, lootHud } from "./loot-hud";
import {
	fieldJournal,
	type JournalEntry,
	performancePanel,
	waypointOverlay,
} from "./region-hud-panels";
import "./region-hud.css";
import { journalScreen } from "./journal-screen";
import "./region-hud-bottom.css";
import "./hud-bar.css";
import { type CombatStance, combatPanel } from "./combat-panel";
import { companyRoster, type RosterMember } from "./company-roster";
import { type GroundAction, groundMenu } from "./ground-menu";
import { hostileCard, type InspectedHostile } from "./hostile-card";
import { objectCard } from "./object-card";
import { type InspectedResident, shownResident } from "./resident-card";
import { type Stance, stanceBar } from "./stance-bar";
import { type UpdateControls, updateNotice } from "./update-notice";

const speeds = [
	[0, "hudPauseMark"],
	[1, "hudSpeedOne"],
	[2, "hudSpeedTwo"],
	[3, "hudSpeedThree"],
	[10, "hudSpeedTen"],
] as const satisfies readonly (readonly [number, PlainMessage])[];
type Speed = (typeof speeds)[number][0];
type Point = JournalEntry["point"];

const mindLabels = {
	steady: "hudSteady",
	calm: "hudCalm",
	shaken: "hudShaken",
	breaking: "hudBreaking",
} as const satisfies Record<MindState, PlainMessage>;

/** The card's word for how a member stands against the weather. */
const exposureLabels = {
	warm: "cardWarm",
	covered: "cardCovered",
	cold: "cardCold",
	soaked: "cardSoaked",
} as const satisfies Record<string, PlainMessage>;
const tasks = {
	idle: "hudIdle",
	move: "hudMoving",
	gather: "hudSeekingWood",
	work: "hudGoingToWork",
	wait: "hudWaiting",
	rest: "hudResting",
	lie: "hudLying",
	focus: "hudFocusing",
	holdPost: "hudHoldingPost",
	fallBack: "hudFallingBack",
	down: "hudDead",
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
		/** Opens or closes the map of the Broad. */
		map(): void;
		stance(stance: Stance): void;
		combatStance(stance: CombatStance): void;
		ground(action: GroundAction): void;
		select(add: boolean, double: boolean): void;
		pick(index: number, add: boolean): void;
		go(point: Point): void;
		interact(id: string, action: LootAction): void;
		/** The selected object's model as a still picture. */
		picture(marker: LootMarker): Promise<string | undefined> | undefined;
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
	const sky = element("span", "", formatMessage("hudSeason"));
	date.append(clock, sky);
	hud.time.classList.add("kf-hud-panel", "kf-paper");
	const timeControls = element("div", "kf-hud-speeds");
	timeControls.setAttribute("role", "group");
	timeControls.setAttribute("aria-label", formatMessage("settingsSpeed"));
	let speed: Speed = 1;
	function step(delta: -1 | 1) {
		const index = speeds.findIndex(([value]) => value === speed);
		const next = speeds[(index + delta + speeds.length) % speeds.length];
		if (next) actions.speed(next[0]);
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
	const segments = speeds.map(([value, label], index) => {
		const control = button(label, () => {
			if (value === 0) actions.pause();
			else actions.speed(value);
		});
		control.setAttribute(
			"aria-keyshortcuts",
			index === 0 ? "Space" : `F${index}`,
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
	const needle = icon(20, path("m10 2 3 8H7Z"), path("m10 18 3-8H7Z"));
	needle.classList.add("kf-hud-needle");
	north.replaceChildren(needle);
	north.setAttribute("aria-label", formatMessage("hudNorth"));
	north.title = formatMessage("hudNorth");
	const menu = button("baseMenu", actions.menu);
	menu.prepend(icon(18, path("M3 6h14M3 10h14M3 14h14")));
	menu.append(element("kbd", "kf-key", formatMessage("hudEscapeKey")));
	menu.setAttribute("aria-haspopup", "dialog");
	menu.setAttribute("aria-keyshortcuts", "Escape");
	// The map button sits under the bar, in its own small panel.
	const map = button("worldMapOpen", actions.map);
	map.classList.add("kf-hud-map", "kf-hud-panel", "kf-paper");
	map.prepend(
		icon(18, path("M3 5l4-2 6 2 4-2v12l-4 2-6-2-4 2ZM7 3v12m6-10v12")),
	);
	const mapKey = element("kbd", "kf-key");
	map.append(mapKey);
	map.setAttribute("aria-keyshortcuts", "M");
	const rule = () => element("span", "kf-hud-bar__rule");
	hud.controls.classList.add("kf-hud-panel", "kf-paper");
	camera.append(modes, rule(), centre, north, rule(), menu);
	let attached = false;
	let compass = Number.NaN;
	const performance = performancePanel(translator);
	hud.top.prepend(camera);
	hud.top.append(performance.root, map);

	const bottom = element("div", "kf-region-bottom");
	const card = hud.portrait(name ?? formatMessage("varn"), actions.select);
	const hostile = hostileCard(translator);
	// A resident is shown on the object card, the one a chest or a plant gets, in the member card's place.
	const resident = objectCard(translator);
	let residentShown = false;
	const stances = stanceBar(translator, actions.stance);
	const roster = companyRoster(translator, actions.pick);
	const combat = combatPanel(translator, { stance: actions.combatStance });
	const instruction = element(
		"p",
		"kf-region-instruction kf-paper",
		formatMessage("regionAimMove"),
	);
	instruction.setAttribute("role", "status");
	const hint = element(
		"p",
		"kf-region-instruction kf-region-hint kf-paper",
		formatMessage("hudRightClickHint"),
	);
	const journal = fieldJournal(translator, actions.go);
	hud.top.append(journal.root);
	const journalFull = journalScreen(translator, actions.go);
	hud.root.append(journalFull.root);
	// One grid row: the card, the centre column (hint, gait, company) and the journal never overlap.
	const middle = element("div", "kf-region-centre");
	middle.append(instruction, hint, roster.root);
	// Gait and stance sit together at the right of the band; the journal moved to the top right.
	const orders = element("div", "kf-region-orders");
	orders.append(stances.root, combat.root);
	let inspected = false;
	const loot = lootHud(
		hud.root,
		canvas,
		translator,
		actions.interact,
		actions.picture,
		(shown) => {
			card.root.hidden = shown || inspected || residentShown;
		},
	);
	bottom.append(
		card.root,
		hostile.root,
		resident.root,
		loot.card,
		middle,
		orders,
	);
	// The band's own width, in the HUD's scaled pixels: under it the journal folds to a title and a last line.
	if (typeof ResizeObserver === "function")
		new ResizeObserver(() => {
			bottom.dataset.compact = String(bottom.clientWidth < 1100);
		}).observe(bottom);
	const waypoints = waypointOverlay(translator);
	hud.root.append(waypoints.root, bottom);

	const floats = combatFloats(canvas);
	const ground = groundMenu(hud.root, translator, actions.ground);

	if (previous) previous.replaceWith(hud.root);
	else document.body.append(hud.root);

	let clockLabel = "";
	let statsLabel = "";
	let controlLabel = "";
	let bindingLabel = "";
	return {
		root: hud.root,
		box: hud.box,
		showControls() {
			hud.controls.hidden = false;
			hud.controls.querySelector("button")?.focus();
		},
		loot,
		ground,
		/** The map key's label on the player's layout, shown on the map button. */
		mapKey(label: string) {
			mapKey.textContent = label;
			map.title = formatMessage("hudKeyHint", {
				label: formatMessage("worldMapTitle"),
				key: label,
			});
		},
		journalScreen: journalFull,
		closePanel() {
			if (journalFull.close()) return true;
			if (ground.close()) return true;
			if (loot.close()) return true;
			if (hud.controls.hidden) return false;
			hud.controls.hidden = true;
			canvas.focus({ preventScroll: true });
			return true;
		},
		journal: journal.update,
		combat: combat.update,
		/** Puts a hostile's sheet in place of the member card, or gives the card back. */
		inspect(target: InspectedHostile | undefined) {
			hostile.update(target);
			inspected = Boolean(target);
			card.root.hidden =
				inspected || residentShown || loot.selected !== undefined;
		},
		/** Puts a resident's card in place of the member card, or gives the card back. */
		inspectResident(target: InspectedResident | undefined) {
			resident.update(target && shownResident(target, translator));
			residentShown = Boolean(target);
			card.root.hidden =
				inspected || residentShown || loot.selected !== undefined;
		},
		floats,
		waypointLayer: waypoints.root,
		waypoints: waypoints.update,
		performance: performance.update,

		clock(
			time: { day: number; hour: number },
			elapsed: number,
			now: number,
			/** Whether it rains: the sky line says so. */
			raining = false,
		) {
			hud.time.dataset.clockSample = JSON.stringify({ elapsed, now });
			const label = `${time.day}:${time.hour}:${raining}`;
			if (label === clockLabel) return;
			clockLabel = label;
			clock.dataset.day = String(time.day);
			clock.dataset.hour = String(time.hour);
			clock.textContent = formatMessage("menuSavedOn", time);
			sky.textContent = formatMessage(raining ? "hudSeasonRain" : "hudSeason");
			sky.dataset.weather = raining ? "rain" : "clear";
		},
		update(state: {
			speed: Speed;
			/** How many members are selected, and whether the controlled one is a woman (for agreement). */
			selection: { count: number; feminine: boolean };
			attached: boolean;
			aiming: boolean;
			stance: Stance;
			binding: string;
			yaw: number;
			stats: {
				mind: MindState;
				health: number;
				task: keyof typeof tasks;
				gait: Stance;
			};
			needs: { hunger: number; fatigue: number; morale: number };
			wound?: string;
			/** A recruit's loyalty: its card says it is a recruit and how loyal. */
			loyalty?: number;
			/** How the member stands against the night and the rain, said on the card. */
			exposure?: keyof typeof exposureLabels;
			portrait?: string;
			/** The controlled member's name, when the selection can change. */
			name?: string;
			roster: readonly RosterMember[];
		}) {
			speed = state.speed;
			const { stats } = state;
			const selected = state.selection.count > 0;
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
			const { count, feminine } = state.selection;
			const label = `${count}:${feminine}:${stats.mind}:${stats.health}:${stats.task}:${stats.gait}:${JSON.stringify(state.needs)}:${state.wound}:${state.loyalty}:${state.exposure}:${state.portrait?.length}:${state.name}`;
			if (label !== statsLabel) {
				statsLabel = label;
				const activity = formatMessage(
					stats.task === "move" && stats.gait !== "walk"
						? stats.gait === "run"
							? "hudRunning"
							: "hudSneaking"
						: tasks[stats.task],
				).toLowerCase();
				const recruit =
					(state.loyalty === undefined
						? ""
						: ` · ${formatMessage("cardRecruit", { loyalty: state.loyalty })}`) +
					(state.exposure
						? ` · ${formatMessage(exposureLabels[state.exposure])}`
						: "");
				card.update(selected, {
					...stats,
					needs: state.needs,
					wound: state.wound,
					portrait: state.portrait,
					name: state.name,
					label: formatMessage(mindLabels[stats.mind]),
					task:
						(!selected
							? formatMessage("cardIdle", { activity })
							: count > 1
								? formatMessage("cardSelectedMany", { activity, count })
								: formatMessage(
										feminine ? "cardSelectedFeminine" : "cardSelected",
										{
											activity,
										},
									)) + recruit,
				});
			}
			roster.update(state.roster);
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
			const controls = `${speed}:${state.attached}:${state.stance}:${selected}:${state.aiming}`;
			if (controls === controlLabel) return;
			controlLabel = controls;
			update.allow(speed === 0);
			for (const [index, control] of segments.entries())
				control.setAttribute(
					"aria-pressed",
					String(speed === speeds[index]?.[0]),
				);
			segments[0]?.setAttribute(
				"aria-label",
				formatMessage(speed === 0 ? "combatResume" : "combatPause"),
			);
			attached = state.attached;
			follow.setAttribute("aria-pressed", String(attached));
			free.setAttribute("aria-pressed", String(!attached));
			stances.select(state.stance, selected);
			instruction.hidden = !state.aiming;
			hint.hidden = state.aiming;
		},
		fail() {
			hud.root.append(
				element("p", "kf-base-error", formatMessage("regionUnavailable")),
			);
		},
	};
}
