import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import type { SquadPortrait } from "./squad-portraits";
import "./ford-base.css";
import "./ford-map.css";

type Point = { x: number; y: number };
type Entry = { line: string; cause: string };

/** The whole screen is the valley; the interface stays at the edges and out of the way. */
export function mountFordBaseHud(
	canvas: HTMLCanvasElement,
	translator: Translator,
	actions: {
		pause(): void;
		speed(value: number): void;
		portrait(id: number, add: boolean, double: boolean): void;
		choose(value: "help" | "rob"): void;
		language(): void;
		save(): boolean;
		settings(): void;
		playtest?: { build: string; finish(): void };
		stance(value: "hold" | "aggressive" | "skirmish"): void;
		guard(): void;
		rally(): void;
		retreat(): void;
	},
	previous?: HTMLElement,
) {
	const { formatMessage } = translator;
	const root = element("main", "kf-base");
	const button = (
		label: PlainMessage | string,
		onPress: () => void,
		raw = false,
	) => {
		const control = element(
			"button",
			"kf-base-btn",
			raw ? label : formatMessage(label as PlainMessage),
		);
		control.type = "button";
		control.addEventListener("click", onPress);
		return control;
	};

	canvas.tabIndex = 0;
	canvas.classList.add("kf-base-canvas");
	canvas.setAttribute("aria-label", formatMessage("fordField"));

	const top = element("header", "kf-base-top");
	const clock = element("p", "kf-base-clock");
	const time = element("div", "kf-base-time");
	const pause = button("combatPause", actions.pause);
	const speeds = [1, 2, 3].map((value) =>
		button(`baseSpeed${value}` as PlainMessage, () => actions.speed(value)),
	);
	time.append(pause, ...speeds);
	const tools = element("div", "kf-base-tools");
	const chronicleButton = button("ferryChronicle", () => toggle(chronicle));
	const controlsButton = button("baseControls", () => toggle(controls));
	const home = element("a", "kf-base-link", formatMessage("combatBack"));
	home.href = "/";
	const save = button("baseSave", () => {
		save.textContent = formatMessage(
			actions.save() ? "baseSaved" : "baseSaveFailed",
		);
		setTimeout(() => {
			save.textContent = formatMessage("baseSave");
		}, 2500);
	});
	tools.append(
		chronicleButton,
		controlsButton,
		save,
		button("baseSettings", actions.settings),
		button("baseLanguage", actions.language),
		home,
	);
	const readout = element("div");
	readout.append(clock);
	if (actions.playtest) {
		readout.append(
			element(
				"p",
				"kf-base-clock",
				formatMessage("version", {
					version: actions.playtest.build,
				}),
			),
		);
		tools.append(button("playtestFinish", actions.playtest.finish));
	}
	top.append(readout, time, tools);

	const banner = element("p", "kf-base-paused", formatMessage("basePaused"));
	banner.hidden = true;

	const notes = element("div", "kf-base-notes");
	notes.setAttribute("aria-live", "polite");

	const choice = element("div", "kf-base-choice");
	choice.append(
		element("p", "", formatMessage("baseChoice")),
		button("ferryHelp", () => actions.choose("help")),
		button("ferryRob", () => actions.choose("rob")),
	);
	choice.hidden = true;

	const drawer = (title: PlainMessage) => {
		const box = element("aside", "kf-base-drawer");
		const head = element("div", "kf-base-drawer-head");
		head.append(
			element("h2", "", formatMessage(title)),
			button("baseClose", () => {
				box.hidden = true;
				canvas.focus({ preventScroll: true });
			}),
		);
		const body = element("div", "kf-base-drawer-body");
		box.append(head, body);
		box.hidden = true;
		return { box, body };
	};
	const chronicle = drawer("ferryChronicle");
	const controls = drawer("baseControls");
	controls.body.append(
		...formatMessage("baseControlsHelp")
			.split(" · ")
			.map((line) => element("p", "", line)),
	);
	function toggle(target: { box: HTMLElement }) {
		const open = target.box.hidden;
		chronicle.box.hidden = true;
		controls.box.hidden = true;
		target.box.hidden = !open;
	}

	// Compact roster: a face, a name, a state; click selects, Shift adds, double click centres.
	const roster = element("div", "kf-base-roster");
	const chips = new Map<
		number,
		{ root: HTMLButtonElement; state: HTMLElement }
	>();
	let lastPortraitClick: { id: number; time: number } | undefined;
	function chip(entry: SquadPortrait) {
		const root = element("button", "kf-base-chip");
		root.type = "button";
		const face = element("span", "kf-base-face");
		face.style.background = entry.color;
		const text = element("span", "kf-base-chip-text");
		const state = element("span", "kf-base-chip-state");
		text.append(element("strong", "", formatMessage(entry.name)), state);
		root.append(face, text);
		root.addEventListener("click", (event) => {
			const now = performance.now();
			const double =
				lastPortraitClick?.id === entry.id &&
				now - lastPortraitClick.time < 320;
			lastPortraitClick = double ? undefined : { id: entry.id, time: now };
			actions.portrait(entry.id, event.shiftKey, double);
		});
		roster.append(root);
		return { root, state };
	}

	// Actions that are not a click on the field live on the selection, as in the genre.
	const orders = element("div", "kf-base-orders");
	const stanceButtons = (["hold", "aggressive", "skirmish"] as const).map(
		(value) => {
			const label = {
				hold: "combatHold",
				aggressive: "combatAggressive",
				skirmish: "combatSkirmish",
			}[value] as PlainMessage;
			const control = button(label, () => actions.stance(value));
			control.dataset.stance = value;
			return control;
		},
	);
	orders.append(
		...stanceButtons,
		button("guard", actions.guard),
		button("combatRally", actions.rally),
		button("retreat", actions.retreat),
	);
	orders.hidden = true;

	const menu = element("div", "kf-base-menu");
	menu.setAttribute("role", "menu");
	menu.hidden = true;
	const closeMenu = () => {
		menu.hidden = true;
	};
	window.addEventListener("pointerdown", (event) => {
		if (!menu.hidden && !menu.contains(event.target as Node)) closeMenu();
	});
	window.addEventListener("keydown", (event) => {
		if (event.key === "Escape") closeMenu();
	});

	const box = element("div", "kf-base-box");
	box.hidden = true;

	root.append(
		canvas,
		top,
		banner,
		notes,
		choice,
		chronicle.box,
		controls.box,
		orders,
		roster,
		menu,
		box,
	);
	if (previous) previous.replaceWith(root);
	else document.body.append(root);

	const shown = new Set<string>();
	let seenEntries = 0;
	function note(entry: Entry) {
		const card = element("div", "kf-base-note");
		card.append(
			element("p", "", entry.line),
			element("p", "kf-base-cause", entry.cause),
		);
		notes.append(card);
		while (notes.children.length > 3) notes.firstElementChild?.remove();
		setTimeout(() => card.classList.add("kf-base-note--fade"), 7000);
		setTimeout(() => card.remove(), 8000);
	}

	return {
		root,
		menu(at: Point, items: readonly { label: string; run(): void }[]) {
			menu.replaceChildren(
				...items.map(({ label, run }) => {
					const item = button(
						label,
						() => {
							closeMenu();
							run();
						},
						true,
					);
					item.setAttribute("role", "menuitem");
					return item;
				}),
			);
			menu.style.left = `${Math.min(at.x, window.innerWidth - 220)}px`;
			menu.style.top = `${Math.min(at.y, window.innerHeight - 40 * items.length - 12)}px`;
			menu.hidden = false;
			(menu.firstElementChild as HTMLElement | null)?.focus();
		},
		box(start?: Point, end?: Point) {
			box.hidden = !start || !end;
			if (!start || !end) return;
			box.style.left = `${Math.min(start.x, end.x)}px`;
			box.style.top = `${Math.min(start.y, end.y)}px`;
			box.style.width = `${Math.abs(end.x - start.x)}px`;
			box.style.height = `${Math.abs(end.y - start.y)}px`;
		},
		update(view: {
			paused: boolean;
			speed: number;
			clock: string;
			canChoose: boolean;
			entries: readonly Entry[];
			portraits: readonly SquadPortrait[];
			selected: ReadonlySet<number>;
			eligible: ReadonlySet<number>;
			stance: string;
		}) {
			clock.textContent = view.clock;
			banner.hidden = !view.paused;
			pause.textContent = formatMessage(
				view.paused ? "combatResume" : "combatPause",
			);
			pause.classList.toggle("kf-base-btn--on", view.paused);
			for (const [index, control] of speeds.entries())
				control.classList.toggle(
					"kf-base-btn--on",
					!view.paused && view.speed === index + 1,
				);
			choice.hidden = !view.canChoose;
			// New chronicle entries surface briefly as notes, then live in the chronicle.
			for (const entry of view.entries.slice(seenEntries)) {
				const key = `${entry.line}|${entry.cause}`;
				if (!shown.has(key)) {
					shown.add(key);
					note(entry);
				}
			}
			if (view.entries.length !== seenEntries) {
				seenEntries = view.entries.length;
				chronicle.body.replaceChildren(
					...[...view.entries].reverse().map((entry) => {
						const item = element("div", "kf-base-entry");
						item.append(
							element("p", "", entry.line),
							element("p", "kf-base-cause", entry.cause),
						);
						return item;
					}),
				);
			}
			for (const entry of view.portraits) {
				const current = chips.get(entry.id) ?? chip(entry);
				chips.set(entry.id, current);
				current.state.textContent = formatMessage(entry.status ?? entry.state);
				current.root.classList.toggle(
					"kf-base-chip--on",
					view.selected.has(entry.id),
				);
				current.root.disabled = !view.eligible.has(entry.id);
			}
			orders.hidden = view.selected.size === 0;
			for (const control of stanceButtons)
				control.classList.toggle(
					"kf-base-btn--on",
					control.dataset.stance === view.stance,
				);
		},
		reset() {
			shown.clear();
			seenEntries = 0;
			notes.replaceChildren();
		},
	};
}
