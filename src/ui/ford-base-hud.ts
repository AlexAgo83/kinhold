import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { fieldHud } from "./field-hud";
import type { SquadPortrait } from "./squad-portraits";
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
		stance(value: "hold" | "aggressive" | "skirmish"): void;
		guard(): void;
		rally(): void;
		retreat(): void;
	},
	previous?: HTMLElement,
) {
	const { formatMessage } = translator;
	const hud = fieldHud(canvas, translator, "fordField", actions.pause);
	const { root, button, top, time, tools, returnLink, controls } = hud;
	const clock = element("p", "kf-base-clock");
	top.prepend(clock);
	const speeds = [1, 2, 3].map((value) =>
		button(`baseSpeed${value}` as PlainMessage, () => actions.speed(value)),
	);
	time.append(...speeds);
	const chronicleButton = button("ferryChronicle", () => toggle(chronicle.box));
	const controlsButton = button("baseControls", () => toggle(controls));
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
		returnLink,
	);
	const notes = element("div", "kf-base-notes");
	notes.setAttribute("aria-live", "polite");

	const choice = element("div", "kf-base-choice");
	choice.append(
		element("p", "", formatMessage("baseChoice")),
		button("ferryHelp", () => actions.choose("help")),
		button("ferryRob", () => actions.choose("rob")),
	);
	choice.hidden = true;

	const chronicle = hud.drawer("ferryChronicle");
	function toggle(target: HTMLElement) {
		const open = target.hidden;
		chronicle.box.hidden = true;
		controls.hidden = true;
		target.hidden = !open;
	}

	const roster = element("div", "kf-base-roster");
	const chips = new Map<number, ReturnType<typeof hud.portrait>>();
	function chip(entry: SquadPortrait) {
		const view = hud.portrait(
			formatMessage(entry.name),
			entry.color,
			(add, double) => actions.portrait(entry.id, add, double),
		);
		roster.append(view.root);
		return view;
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

	root.append(notes, choice, chronicle.box, orders, roster, menu);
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
		box: hud.box,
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
			hud.updatePause(view.paused);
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
				current.update(
					view.selected.has(entry.id),
					view.eligible.has(entry.id),
					formatMessage(entry.status ?? entry.state),
				);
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
