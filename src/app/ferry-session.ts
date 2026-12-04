import { fordContent } from "../../content/ford";
import {
	ferrySites,
	fordField,
	fordFieldEncounter,
} from "../../content/ford-field";
import { createFerryCamera } from "../render/ferry-camera";
import { startFordScene } from "../render/ford-scene";
import type { CombatSnapshot } from "../sim/combat";
import { fieldAidOptions } from "../sim/combat-aid";
import { active } from "../sim/combat-movement";
import type { CombatEvent, CombatPoint } from "../sim/combat-types";
import { createFerrySurvivors } from "../sim/ferry-survivors";
import { FIRST_TIME_PROTECTION_DAYS } from "../sim/ford-failure";
import type { FordOrder } from "../sim/ford-tactics";
import { createSeededUint32 } from "../sim/seeded-random";
import {
	createTranslator,
	type Translator,
} from "../ui/catalogs/format-message";
import { mountFerryPanel } from "../ui/ferry-panel";
import { mountFordHud } from "../ui/ford-hud";
import { fordPreferences } from "../ui/ford-preferences";
import { isMotionReduced } from "../ui/motion";
import { bindFordInput, type FordAction } from "./ferry-input";
import { ferryView } from "./ferry-view";
import { fordCombatCamera } from "./ford-combat-camera";
import { fordDiscovery } from "./ford-discovery";
import { fordResidents, localizeFordMap } from "./ford-map-view";
import type { FordPlaytest } from "./playtest-session";
import { squadPortraitView } from "./squad-view";

const speeds = [0.5, 1, 1.5, 2];
type Fighter = CombatSnapshot["fighters"][number];
export async function startFerrySession(
	canvas: HTMLCanvasElement,
	initialTranslator: Translator,
	playtest?: FordPlaytest,
) {
	const setup = fordFieldEncounter();
	const roster = setup.fighters.filter(({ side }) => side === "company");
	const preferences =
		playtest?.preferences ?? fordPreferences(initialTranslator.locale);
	const seedSource = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
	const nextSeed = createSeededUint32(seedSource);
	let seed = nextSeed();
	const newScenario = () =>
		createFerrySurvivors(fordContent, setup, ferrySites, seed);
	let scenario = newScenario();
	let combat = scenario.combat;
	let snapshot = combat.snapshot();
	const origin = setup.fighters[0] ?? { x: 250, y: fordField.crossing };
	let eligible: Fighter[] = [];
	let selected = new Set(roster.map(({ id }) => id));
	const groups = new Map<number, number[]>([[1, [...selected]]]);
	let controlled: number | undefined = roster[0]?.id;
	let movement: CombatPoint | undefined;
	let paused = true;
	let ended = false;
	let wipeReported = false;
	let speedIndex = 1;
	let order: FordOrder["kind"] = "move";
	let aiming = false;
	let rules = false;
	const combatCamera = fordCombatCamera();
	let rallyPending = false;
	let stancePending: CombatSnapshot["groups"]["company"]["stance"] | undefined;
	let formationPending:
		| CombatSnapshot["groups"]["company"]["formation"]
		| undefined;
	let previous: number | undefined;
	let arrived = true;
	let openingHidden = false;
	let chronicleOpen = false;
	let chronicleRead = 0;
	const discovery = fordDiscovery(() => {
		if (!ended && view) paint();
	});
	function mountInterface(previousRoot?: HTMLElement) {
		const localized = createTranslator([preferences.values.language]);
		document.documentElement.lang = localized.locale;
		document.title = localized.formatMessage(
			playtest ? "playtestTitle" : "title",
		);
		const scenarioPanel = mountFerryPanel(localized, {
			dismissArrival() {
				arrived = false;
				paint();
				canvas.focus({ preventScroll: true });
			},
			toggleOpening() {
				openingHidden = !openingHidden;
				paint();
			},
			toggleChronicle() {
				chronicleOpen = !chronicleOpen;
				paint();
			},
			choose(value) {
				if (scenario.choose(value)) openingHidden = true;
				paint();
			},
		});
		const hudPanel = mountFordHud(
			canvas,
			localized,
			{
				pause: () => dispatch({ type: "pause" }),
				speed: (amount) => dispatch({ type: "speed", amount }),
				zoom: (amount) => dispatch({ type: "zoom", amount }),
				centre: () => dispatch({ type: "centre" }),
				restart: () => dispatch({ type: "restart" }),
				order: (value) => dispatch({ type: "order", order: value }),
				portrait: (id) => dispatch({ type: "portrait", id }),
				group: (number) => dispatch({ type: "group", number }),
				language() {
					({
						localized: translator,
						scenarioPanel: ferryPanel,
						hudPanel: hud,
					} = mountInterface(hud.root));
					hud.rules(rules);
					if (view) {
						localizeFordMap(translator, view);
						paint();
					} else hud.fail();
					hud.settings();
				},
				settings() {
					if (!paused) dispatch({ type: "pause" });
				},
				automatic: (enabled) => dispatch({ type: "automatic", enabled }),
				rules: () => dispatch({ type: "rules" }),
				stance: (value) => dispatch({ type: "stance", value }),
				formation: (value) => dispatch({ type: "formation", value }),
				rally: () => dispatch({ type: "rally" }),
				aid: () => dispatch({ type: "aid" }),
			},
			roster.length,
			scenarioPanel,
			preferences,
			previousRoot,
			playtest && {
				build: playtest.build,
				privacy: () => playtest.privacy(localized),
				finish() {
					if (ended) return;
					ended = true;
					paused = true;
					playtest.retell(localized);
				},
			},
		);
		return { localized, scenarioPanel, hudPanel };
	}
	let {
		localized: translator,
		scenarioPanel: ferryPanel,
		hudPanel: hud,
	} = mountInterface();
	const rig = createFerryCamera(origin, fordField.side, isMotionReduced());
	let view: Awaited<ReturnType<typeof startFordScene>>;
	try {
		view = await startFordScene(canvas, fordField, rig, isMotionReduced, {
			ferry: true,
		});
		rig.setAutomatic(preferences.values.automatic);
		localizeFordMap(translator, view);
	} catch (error) {
		playtest?.session.graphicsError();
		console.error(error);
		hud.fail();
		return;
	}

	function ready(fighter: Fighter) {
		return active(fighter) && fighter.morale !== "breaking";
	}
	function lookup(id: number | undefined) {
		return snapshot.fighters.find((fighter) => fighter.id === id);
	}

	function centreOf(fighters: readonly CombatPoint[]) {
		if (!fighters.length) return origin;
		return {
			x:
				fighters.reduce((sum, fighter) => sum + fighter.x, 0) / fighters.length,
			y:
				fighters.reduce((sum, fighter) => sum + fighter.y, 0) / fighters.length,
		};
	}
	function squadCentre() {
		return centreOf(eligible.filter(({ id }) => selected.has(id)));
	}

	function setControlled(id: number | undefined) {
		controlled = id;
		if (id !== undefined) selected = new Set([id]);
		const fighter = lookup(id);
		if (fighter) rig.centre(fighter);
	}

	function submit(
		kind: FordOrder["kind"],
		point: CombatPoint,
		target?: number,
		ids = [...selected],
	) {
		if (!ids.length || snapshot.winner) return;
		combat.queue(ids, { kind, point, target });
		aiming = false;
	}

	function pick(
		point: CombatPoint,
		action: "select" | "selectType" | "context",
		add?: boolean,
	) {
		const hit = view.pick(point);
		const fighter = lookup(hit.id);
		const ground = hit.point;
		if (action !== "context" && !aiming) {
			if (fighter?.side === "company" && ready(fighter)) {
				const matches =
					action === "selectType"
						? eligible.filter(({ weapon }) => weapon === fighter.weapon)
						: [fighter];
				if (!add) selected.clear();
				for (const { id } of matches) selected.add(id);
			} else if (
				fighter?.side === "raiders" &&
				ready(fighter) &&
				controlled !== undefined
			) {
				submit("attack", fighter, fighter.id, [controlled]);
			} else if (!add) selected.clear();
			return;
		}

		const destination = fighter ?? ground;
		if (!destination) return;
		const kind = aiming
			? order
			: fighter?.side === "raiders" && ready(fighter)
				? "attack"
				: "move";
		if (kind === "attack") {
			if (fighter?.side === "raiders" && ready(fighter))
				submit(kind, fighter, fighter.id);
		} else if (kind === "work") {
			if (fighter?.side === "company" && fieldAidOptions(fighter).length)
				submit(kind, fighter, fighter.id);
			else if (ground && setup.canWalk(ground)) submit(kind, ground);
		} else if (setup.canWalk(destination)) {
			submit(kind, destination);
		}
	}

	function dispatch(action: FordAction) {
		if (!view || ended) return;
		switch (action.type) {
			case "move":
				movement = action.direction;
				return;
			case "zoom":
				rig.zoom(action.amount);
				hud.range(rig.command);
				return;
			case "orbit":
				rig.orbit(action.amount);
				return;
			case "pan":
				rig.pan(action.delta.x, action.delta.y, canvas.clientHeight);
				return;
			case "automatic":
				rig.setAutomatic(action.enabled);
				hud.range(rig.command);
				return;
			case "centre":
				rig.centre(
					rig.command ? squadCentre() : (lookup(controlled) ?? origin),
				);
				return;
			case "radial":
				hud.radial(action.enabled);
				return;
			case "rules":
				rules = !rules;
				hud.rules(rules);
				return;
			case "stance":
				stancePending = action.value;
				break;
			case "formation":
				formationPending = action.value;
				break;
			case "rally":
				rallyPending = true;
				break;
			case "aid": {
				const fighter = lookup(controlled);
				if (
					fighter &&
					fieldAidOptions(fighter).length &&
					controlled !== undefined
				)
					submit("work", fighter, controlled, [controlled]);
				break;
			}
			case "pause":
				paused = !paused;
				previous = undefined;
				if (action.centre && rig.command) rig.centre(squadCentre());
				break;
			case "speed":
				speedIndex = Math.max(
					0,
					Math.min(speeds.length - 1, speedIndex + action.amount),
				);
				break;
			case "group":
				if (action.assign) groups.set(action.number, [...selected]);
				else
					selected = new Set(
						groups
							.get(action.number)
							?.filter((id) => eligible.some((fighter) => fighter.id === id)),
					);
				if (action.centre && selected.size) rig.centre(squadCentre());
				break;
			case "portrait":
				if (eligible.some(({ id }) => id === action.id))
					setControlled(action.id);
				break;
			case "cycle": {
				const index = eligible.findIndex(({ id }) => id === controlled);
				setControlled(eligible[(index + 1) % eligible.length]?.id);
				break;
			}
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
			case "select":
			case "selectType":
			case "context":
				pick(action.point, action.type, action.add);
				break;
			case "order":
				order = action.order;
				aiming = Boolean(selected.size);
				if (order === "guard") submit(order, squadCentre());
				if (order === "retreat")
					submit(order, {
						x: Math.round(Math.min(origin.x - 12, squadCentre().x - 8)),
						y: fordField.crossing,
					});
				break;
			case "restart":
				wipeReported = false;
				playtest?.session.companyCreated();
				seed = nextSeed();
				arrived = true;
				openingHidden = chronicleOpen = false;
				chronicleRead = 0;
				discovery.reset();
				ferryPanel.reset();
				scenario = newScenario();
				combat = scenario.combat;
				combatCamera.reset();
				controlled = roster[0]?.id;
				selected = new Set(roster.map(({ id }) => id));
				groups.clear();
				groups.set(1, [...selected]);
				paused = true;
				rallyPending = false;
				stancePending = undefined;
				formationPending = undefined;
				aiming = false;
				order = "move";
				previous = undefined;
				rig.centre(origin);
				break;
		}
		paint();
	}

	function paint(events: readonly CombatEvent[] = []) {
		snapshot = combat.snapshot();
		const ferry = scenario.snapshot();
		if (
			playtest &&
			ferry.day > FIRST_TIME_PROTECTION_DAYS &&
			!wipeReported &&
			roster.every(({ id }) => {
				const fighter = snapshot.fighters.find(
					(candidate) => candidate.id === id,
				);
				return !fighter || !active(fighter);
			})
		) {
			wipeReported = true;
			playtest.session.squadWiped();
		}
		eligible = snapshot.fighters.filter(
			(fighter) => fighter.side === "company" && ready(fighter),
		);
		const ids = new Set(eligible.map(({ id }) => id));
		for (const id of selected) if (!ids.has(id)) selected.delete(id);
		if (controlled === undefined || !ids.has(controlled))
			controlled = eligible[0]?.id;
		const queue = combat.queued();
		const company = snapshot.groups.company;
		const direct = lookup(controlled);
		hud.update({
			paused,
			queued: queue.length,
			speed: speeds[speedIndex] ?? 1,
			order,
			aiming,
			seed,
			finished: snapshot.winner,
			canAid: Boolean(direct && fieldAidOptions(direct).length),
			canRally:
				eligible.some(({ leader }) => leader) &&
				snapshot.fighters.some(
					({ side, morale }) => side === "company" && morale === "breaking",
				),
			stance: stancePending ?? company.stance,
			formation: formationPending ?? company.formation,
		});
		const journey = ferryView(translator, ferry, openingHidden);
		const hints = preferences.values.hints;
		const withoutBleeding = snapshot.fighters.filter(
			(fighter) =>
				fighter.side === "company" && active(fighter) && !fighter.bleeding,
		).length;
		discovery.update(ferry, withoutBleeding < roster.length, hints);
		const cue = discovery.view(translator);
		if (chronicleOpen) chronicleRead = journey.events.length;
		ferryPanel.update(
			{
				...journey,
				rations: translator.formatMessage("ferryCartRations", {
					day: ferry.day,
					food: ferry.food,
				}),
				arrived,
				openingHidden,
				showOpeningToggle: ferry.goals.pending.length > 0,
				chronicleOpen,
				unread: journey.events.length - chronicleRead,
				guidance: cue.line,
				highlightChronicle: cue.kind === "chronicle",
			},
			hints,
		);
		hud.highlightCompany(hints && Boolean(cue.member || cue.kind === "need"));
		hud.company.update({
			portraits: squadPortraitView(
				translator,
				ferry.memories,
				snapshot.fighters,
			),
			selected,
			controlled,
			eligible: ids,
			food: ferry.food,
			withoutBleeding,
			highlightNeeds: hints && cue.kind === "need",
			highlightMember: hints ? cue.member : undefined,
		});
		view.paintMap(journey.marker, fordResidents(scenario, ferry));
		view.paint(
			snapshot.fighters,
			selected,
			controlled,
			paused ? queue : [],
			ferry.fire,
			ferry.hour,
		);
		combatCamera.update(
			rig,
			snapshot.fighters,
			ids,
			Boolean(ferry.threat),
			events,
		);
		hud.range(rig.command);
	}

	function frame(now: number) {
		if (ended) return;
		playtest?.session.frame(now);
		const elapsed = Math.min(50, Math.max(0, now - (previous ?? now)));
		previous = now;
		if (!paused && elapsed) {
			combat.control(
				controlled,
				movement && rig.direction(movement.x, movement.y),
			);
			if (stancePending === "guard") scenario.guard();
			else if (stancePending) combat.setStance("company", stancePending);
			if (formationPending) combat.setFormation("company", formationPending);
			stancePending = undefined;
			formationPending = undefined;
			const rallied = rallyPending ? combat.rally("company") : [];
			rallyPending = false;
			const events = scenario.advance(
				Math.floor(elapsed * (speeds[speedIndex] ?? 1) * 1000),
			);
			if (combat.tick !== snapshot.tick || rallied.length)
				paint([...rallied, ...events]);
		}
		view.frame(
			elapsed,
			lookup(controlled) ?? origin,
			selected.size ? squadCentre() : centreOf(eligible),
			paused,
		);
		requestAnimationFrame(frame);
	}

	bindFordInput(
		canvas,
		dispatch,
		(start, end) => hud.box(start, end),
		(point) => view.pick(point).id === undefined,
	);
	paint();
	requestAnimationFrame(frame);
}
