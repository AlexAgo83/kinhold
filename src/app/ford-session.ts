import { fordContent } from "../../content/ford";
import {
	ferrySites,
	fordField,
	fordFieldEncounter,
} from "../../content/ford-field";
import { configureFinishes } from "../render/bench-off";
import { startFordScene } from "../render/ford-scene";
import type { CombatSnapshot } from "../sim/combat";
import { fieldAidOptions } from "../sim/combat-aid";
import { active } from "../sim/combat-movement";
import type { CombatPoint } from "../sim/combat-types";
import type { FerryGoal } from "../sim/ferry-goals";
import { createFerrySurvivors } from "../sim/ferry-survivors";
import { FIRST_TIME_PROTECTION_DAYS } from "../sim/ford-failure";
import type { FordOrder } from "../sim/ford-tactics";
import { createSeededUint32 } from "../sim/seeded-random";
import {
	createTranslator,
	type Translator,
} from "../ui/catalogs/format-message";
import { savedCharacter } from "../ui/character-creator";
import { mountFordBaseHud } from "../ui/ford-base-hud";
import { fordPreferences } from "../ui/ford-preferences";
import { isMotionReduced } from "../ui/motion";
import { finishesOff, loadSettings, settingsDialog } from "../ui/settings";
import { characterLook } from "./character-look";
import { ferryView } from "./ferry-view";
import { bindFordInput, type FordAction } from "./ford-input";
import { fordResidents, localizeFordMap } from "./ford-map-view";
import { type FordSave, type JournalEntry, writeSave } from "./ford-save";
import type { FordPlaytest } from "./playtest-session";
import { setLeadGender } from "./squad-narration";
import { squadPortraitView } from "./squad-view";

type Fighter = CombatSnapshot["fighters"][number];

/**
 * The Ford as a sandbox: three equal companions, no designated hero, no quest list.
 * Left click selects, right click acts, the camera belongs to the player.
 */
export async function startFordSession(
	canvas: HTMLCanvasElement,
	initialTranslator: Translator,
	playtest?: FordPlaytest,
	loaded?: FordSave,
) {
	// The player starts alone: their own character, without the ferry's other survivors.
	const encounter = fordFieldEncounter();
	const setup = {
		...encounter,
		fighters: encounter.fighters.filter(({ id }) => id === 1),
	};
	const preferences =
		playtest?.preferences ?? fordPreferences(initialTranslator.locale);
	const seedSource = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
	const seed = loaded?.seed ?? createSeededUint32(seedSource)();
	const scenario = createFerrySurvivors(fordContent, setup, ferrySites, seed);
	const combat = scenario.combat;
	// Everything the player does to the simulation, so a save can replay it from the seed.
	const journal: JournalEntry[] = [];
	let clock = 0;
	function apply(entry: JournalEntry) {
		if (entry.op === "queue") combat.queue(entry.ids, entry.order);
		else if (entry.op === "stance") combat.setStance("company", entry.value);
		else if (entry.op === "guard") scenario.guard();
		else if (entry.op === "rally") combat.rally("company");
		else scenario.choose(entry.value);
	}
	function record(entry: JournalEntry) {
		journal.push(entry);
		apply(entry);
	}
	function advance(microseconds: number) {
		scenario.advance(microseconds);
		clock += microseconds;
	}
	if (loaded) {
		for (const entry of loaded.journal) {
			advance(entry.at - clock);
			record(entry);
		}
		advance(loaded.clock - clock);
	}
	let snapshot = combat.snapshot();
	const origin = setup.fighters[0] ?? { x: 250, y: fordField.crossing };
	let eligible: Fighter[] = [];
	let selected = new Set(
		setup.fighters.filter(({ side }) => side === "company").map(({ id }) => id),
	);
	const groups = new Map<number, number[]>();
	let paused = false;
	let ended = false;
	let speed = 1;
	let previous: number | undefined;
	let wipeReported = false;
	let goals: FerryGoal[] = [];

	// The character made in the creator leads the company as member 1 (Varn by default).
	const lead = loaded ? loaded.character : savedCharacter();
	const names = lead ? { varn: lead.name } : {};
	if (lead) setLeadGender(lead.body === "woman" ? "feminine" : "masculine");
	let translator = createTranslator([preferences.values.language], names);
	// The same settings as the main screen; changes made in game apply at once.
	const settings = loadSettings(translator.locale);
	function openSettings() {
		const dialog = settingsDialog(
			translator,
			settings,
			(changed) => {
				const { graphics } = changed;
				configureFinishes({
					off: finishesOff(graphics),
					vegetation: graphics.vegetation,
					resolution: graphics.resolution,
				});
				if (changed.language !== translator.locale) actions.language();
			},
			playtest && (() => playtest.privacy(translator)),
		);
		dialog.addEventListener("close", () => {
			dialog.remove();
			canvas.focus({ preventScroll: true });
		});
		document.body.append(dialog);
		dialog.showModal();
	}
	const actions = {
		playtest: playtest && {
			build: playtest.build,
			finish() {
				if (ended) return;
				ended = true;
				playtest.retell(translator);
			},
		},
		pause: () => dispatch({ type: "pause" }),
		speed: (value: number) => dispatch({ type: "speed", value }),
		portrait(id: number, add: boolean, double: boolean) {
			if (!eligible.some((fighter) => fighter.id === id)) return;
			if (add) {
				if (selected.has(id)) selected.delete(id);
				else selected.add(id);
			} else selected = new Set([id]);
			const fighter = lookup(id);
			if (double && fighter) view.rig.centre(fighter);
			paint();
		},
		stance(value: "hold" | "aggressive" | "skirmish") {
			record({ at: clock, op: "stance", value });
			paint();
		},
		guard() {
			record({ at: clock, op: "guard" });
			paint();
		},
		rally() {
			record({ at: clock, op: "rally" });
			paint();
		},
		retreat() {
			order("retreat", {
				x: Math.round(origin.x - 10),
				y: Math.round(origin.y),
			});
			paint();
		},
		choose(value: "help" | "rob") {
			record({ at: clock, op: "choose", value });
			paint();
		},
		settings: () => openSettings(),
		save() {
			const { day, hour } = scenario.snapshot();
			return writeSave({
				version: 1,
				seed,
				character: lead,
				clock,
				journal,
				savedAt: new Date().toISOString(),
				day,
				hour,
			});
		},
		language() {
			preferences.set("language", translator.locale === "fr" ? "en" : "fr");
			translator = createTranslator([preferences.values.language], names);
			document.documentElement.lang = translator.locale;
			hud = mountFordBaseHud(canvas, translator, actions, hud.root);
			if (view) {
				localizeFordMap(translator, view);
				paint();
			}
		},
	};
	document.documentElement.lang = translator.locale;
	document.title = translator.formatMessage(
		playtest ? "playtestTitle" : "title",
	);
	let hud = mountFordBaseHud(canvas, translator, actions);

	let view: Awaited<ReturnType<typeof startFordScene>>;
	try {
		view = await startFordScene(
			canvas,
			fordField,
			origin,
			isMotionReduced,
			false,
			lead && { id: 1, ...characterLook(lead) },
		);
		localizeFordMap(translator, view);
	} catch (error) {
		playtest?.session.graphicsError();
		console.error(error);
		// Never leave a blank screen: say what failed, in plain words, over the valley.
		const notice = document.createElement("p");
		notice.className = "kf-base-error";
		notice.textContent = `The valley could not be drawn: ${error instanceof Error ? error.message : String(error)}`;
		hud.root.append(notice);
		return;
	}

	const ready = (fighter: Fighter) =>
		active(fighter) && fighter.morale !== "breaking";
	const lookup = (id: number | undefined) =>
		snapshot.fighters.find((fighter) => fighter.id === id);
	function centreOf(points: readonly CombatPoint[]) {
		if (!points.length) return origin;
		return {
			x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
			y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
		};
	}
	const selection = () => eligible.filter(({ id }) => selected.has(id));

	function order(kind: FordOrder["kind"], point: CombatPoint, target?: number) {
		const ids = selection().map(({ id }) => id);
		if (!ids.length || snapshot.winner) return;
		record({ at: clock, op: "queue", ids, order: { kind, point, target } });
	}

	function act(screen: CombatPoint) {
		const hit = view.pick(screen);
		const fighter = lookup(hit.id);
		const { formatMessage } = translator;
		const go = (point: CombatPoint) => ({
			label: formatMessage("baseGoHere"),
			run: () => {
				order("move", point);
				paint();
			},
		});
		if (fighter && fighter.side !== "company" && ready(fighter)) {
			order("attack", fighter, fighter.id);
			return;
		}
		if (fighter?.side === "company" && fieldAidOptions(fighter).length) {
			hud.menu(screen, [
				{
					label: formatMessage("fordAid"),
					run: () => {
						order("work", fighter, fighter.id);
						paint();
					},
				},
				go(fighter),
			]);
			return;
		}
		const ground = hit.point;
		if (!ground) return;
		// Something to do here (the wreck, the huts, the toll): offer it, as a menu on the place.
		const tasks = goals.filter(
			({ kind, point }) =>
				kind !== "wound" &&
				kind !== "rule" &&
				Math.hypot(ground.x - point.x, ground.y - point.y) <= 4,
		);
		if (tasks.length) {
			hud.menu(screen, [
				...tasks.map(({ kind, point }) => ({
					label: formatMessage(`ferryGoal_${kind}`),
					run: () => {
						order("work", point);
						paint();
					},
				})),
				go(ground),
			]);
			return;
		}
		if (setup.canWalk(ground)) order("move", ground);
	}

	function dispatch(action: FordAction) {
		if (!view || ended) return;
		switch (action.type) {
			case "camera":
				view.rig.keys(action.x, action.y, action.turn);
				return;
			case "zoom":
				view.rig.zoom(action.amount);
				return;
			case "orbit":
				view.rig.orbit(action.amount, action.tilt);
				return;
			case "freeCamera":
				view.rig.toggleFree();
				return;
			case "pan":
				view.rig.pan(action.delta.x, action.delta.y, canvas.clientHeight);
				return;
			case "centre":
				view.rig.centre(centreOf(selection().length ? selection() : eligible));
				return;
			case "pause":
				paused = !paused;
				previous = undefined;
				break;
			case "speed":
				if (action.value === 0) paused = !paused;
				else {
					speed = action.value;
					paused = false;
				}
				previous = undefined;
				break;
			case "selectAll":
				selected = new Set(eligible.map(({ id }) => id));
				break;
			case "group":
				if (action.assign) groups.set(action.number, [...selected]);
				else if (groups.has(action.number))
					selected = new Set(groups.get(action.number));
				break;
			case "box": {
				const { start, end } = action;
				const inside = (value: number, a: number, b: number) =>
					value >= Math.min(a, b) && value <= Math.max(a, b);
				if (!action.add) selected.clear();
				for (const { id, x, y } of view.markers()) {
					if (
						inside(x, start.x, end.x) &&
						inside(y, start.y, end.y) &&
						eligible.some((fighter) => fighter.id === id)
					)
						selected.add(id);
				}
				break;
			}
			case "select": {
				const fighter = lookup(view.pick(action.point).id);
				if (fighter?.side === "company" && ready(fighter)) {
					if (action.add) {
						if (selected.has(fighter.id)) selected.delete(fighter.id);
						else selected.add(fighter.id);
					} else selected = new Set([fighter.id]);
					if (action.double) view.rig.centre(fighter);
				} else if (!action.add) selected.clear();
				break;
			}
			case "command":
				act(action.point);
				break;
		}
		paint();
	}

	function paint() {
		snapshot = combat.snapshot();
		const ferry = scenario.snapshot();
		const roster = snapshot.fighters.filter(({ side }) => side === "company");
		if (
			playtest &&
			ferry.day > FIRST_TIME_PROTECTION_DAYS &&
			!wipeReported &&
			roster.every((fighter) => !active(fighter))
		) {
			wipeReported = true;
			playtest.session.squadWiped();
		}
		eligible = roster.filter(ready);
		const ids = new Set(eligible.map(({ id }) => id));
		for (const id of selected) if (!ids.has(id)) selected.delete(id);
		const journey = ferryView(translator, ferry, true);
		goals = [...ferry.goals.pending, ...ferry.goals.open].filter(
			({ kind }) => !["choice", "pack", "raid", "care", "night"].includes(kind),
		);
		hud.update({
			paused,
			speed,
			clock: `${journey.rations} · ${String(ferry.hour).padStart(2, "0")}:00`,
			canChoose: journey.choice,
			entries: journey.events,
			portraits: squadPortraitView(
				translator,
				ferry.memories,
				snapshot.fighters,
			),
			selected,
			eligible: ids,
			stance: snapshot.groups.company.stance,
		});
		// No quest marker: the valley speaks through its people and notes, not floating labels.
		view.paintMap(undefined, fordResidents(scenario, ferry));
		view.paint(
			snapshot.fighters,
			selected,
			undefined,
			[],
			ferry.fire,
			ferry.hour,
		);
	}

	function frame(now: number) {
		if (ended) return;
		playtest?.session.frame(now);
		const elapsed = Math.min(50, Math.max(0, now - (previous ?? now)));
		previous = now;
		if (!paused && elapsed) {
			advance(Math.floor(elapsed * speed * 1000));
			if (combat.tick !== snapshot.tick) paint();
		}
		view.frame(elapsed, origin, origin, paused);
		// Screen positions of the company, read by real-input browser tests.
		canvas.dataset.company = JSON.stringify(
			view
				.markers()
				.filter(({ id }) => eligible.some((fighter) => fighter.id === id))
				.map(({ id, x, y }) => ({ id, x: Math.round(x), y: Math.round(y) })),
		);
		requestAnimationFrame(frame);
	}

	bindFordInput(
		canvas,
		dispatch,
		(start, end) => hud.box(start, end),
		settings.keys,
	);
	playtest?.session.companyCreated();
	paint();
	canvas.focus({ preventScroll: true });
	requestAnimationFrame(frame);
}
