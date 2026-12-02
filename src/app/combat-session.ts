import { fordEncounter } from "../../content/ford-combat";
import { combatField } from "../render/combat-field";
import type { CombatSnapshot } from "../sim/combat";
import { createSquadCombat } from "../sim/combat-squad";
import type { CombatEvent } from "../sim/combat-types";
import type { Translator } from "../ui/catalogs/format-message";
import { mountCombatPanel } from "../ui/combat-panel";
import { mountSquadPanel } from "../ui/squad-panel";
import { combatNarration } from "./combat-narration";
import { squadView } from "./squad-view";

type Hit = Extract<CombatEvent, { type: "hit" }>;

export function startCombatSession(
	canvas: HTMLCanvasElement,
	translator: Translator,
) {
	const { formatMessage } = translator;
	const narration = combatNarration(translator);
	const draw = combatField(canvas, (id) =>
		formatMessage("combatMarker", { id: String(id) }),
	);
	let prepared = true;
	let seed = 42;
	let combat = createSquadCombat(fordEncounter(prepared), seed);
	let scene = combat.snapshot();
	let mode: "ready" | "running" | "paused" = "ready";
	let lastFrame = 0;
	let highlight: { until: number; hit: Hit } | undefined;
	let hitStopUntil = 0;
	let slowUntil = 0;
	let prompt = false;

	const squadPanel = mountSquadPanel(translator, (kind, actor, target) => {
		combat.order(kind, actor, target);
		paint();
	});
	const panel = mountCombatPanel(
		canvas,
		translator,
		{
			deploy(value) {
				prepared = value;
				reset(seed);
			},
			reset,
			toggle() {
				mode = mode === "running" ? "paused" : "running";
				if (mode === "paused") prompt = false;
				paint();
			},
			stance(value) {
				if (
					value === "hold" ||
					value === "aggressive" ||
					value === "guard" ||
					value === "skirmish"
				) {
					combat.setStance("company", value);
					paint();
				}
			},
			formation(value) {
				if (value === "line" || value === "loose") {
					combat.setFormation("company", value);
					paint();
				}
			},
			focus(value) {
				combat.focus("company", value ? Number(value) : undefined);
				paint();
			},
			rally() {
				const events = combat.rally();
				paint(events);
			},
		},
		squadPanel.root,
	);

	function reset(value: number) {
		seed = value;
		combat = createSquadCombat(fordEncounter(prepared), seed);
		mode = "ready";
		highlight = undefined;
		hitStopUntil = 0;
		slowUntil = 0;
		prompt = false;
		panel.reset(prepared, seed);
		squadPanel.reset();
		paint();
	}

	function focusable(fighter: CombatSnapshot["fighters"][number]) {
		return (
			fighter.side === "raiders" &&
			fighter.phase !== "down" &&
			fighter.morale !== "rout" &&
			fighter.morale !== "yield"
		);
	}

	function paint(events: readonly CombatEvent[] = []) {
		scene = combat.snapshot();
		const { stance, formation, focus } = scene.groups.company;
		const forecast =
			focus === undefined ? undefined : combat.forecast("company", focus);
		const targets = scene.fighters.filter(focusable).map((fighter) => ({
			value: String(fighter.id),
			label: narration.name(fighter),
		}));
		const status = scene.winner
			? formatMessage(
					scene.winner === "company"
						? "combatWon"
						: scene.winner === "raiders"
							? "combatLost"
							: "combatDraw",
				)
			: prompt
				? formatMessage("combatPausePrompt")
				: formatMessage(
						mode === "ready"
							? "combatReady"
							: mode === "paused"
								? "combatPaused"
								: "combatRunning",
					);
		panel.update({
			stance,
			formation,
			focus: focus !== undefined && forecast ? String(focus) : "",
			targets,
			forecast: forecast
				? [
						formatMessage("combatChance", {
							chance: String(Math.max(0, forecast.chance)),
						}),
						forecast.strikes !== undefined
							? formatMessage("combatBreakForecast", {
									count: String(forecast.strikes),
									limb: formatMessage(forecast.limb),
								})
							: "",
					]
						.filter(Boolean)
						.join(" ")
				: formatMessage("combatForecastEmpty"),
			status,
			toggle:
				mode === "ready"
					? "combatStart"
					: mode === "paused"
						? "combatResume"
						: "combatPause",
			ready: mode === "ready",
			finished: Boolean(scene.winner),
			canRally:
				!scene.winner &&
				scene.fighters.some(
					(fighter) =>
						fighter.side === "company" &&
						fighter.morale === "breaking" &&
						fighter.phase !== "down",
				),
		});
		const hit = highlight?.hit;
		panel.log(
			events.map((event) => narration.event(event, scene)),
			hit ? narration.event(hit, scene) : undefined,
		);
		const squad = combat.squad();
		squadPanel.update(squadView(translator, squad, scene.fighters));
		const evacuated = squad.resolved.filter(
			([, outcome]) => outcome === "rescued",
		);
		draw(
			{
				...scene,
				fighters: scene.fighters.filter(
					({ id }) =>
						!evacuated.some(([rescued]) => rescued === id) &&
						!squad.members.some(
							(member) => member.id === id && member.deserted,
						),
				),
			},
			hit,
		);
	}

	function frame(now: number) {
		const previous = lastFrame || now;
		lastFrame = now;
		let needsPaint = false;
		if (highlight && now > highlight.until && mode !== "paused") {
			highlight = undefined;
			needsPaint = true;
		}
		if (mode === "running" && !scene.winner && now >= hitStopUntil) {
			const start = Math.max(now - 50, previous, hitStopUntil);
			const slowed = Math.max(0, Math.min(now, slowUntil) - start);
			const events = combat.advance(
				Math.floor((now - start) * 1000 - slowed * 700),
			);
			const impact =
				events.findLast(
					(event): event is Hit =>
						event.type === "hit" &&
						(event.injury === "broken" || event.injury === "destroyed"),
				) ?? events.findLast((event): event is Hit => event.type === "hit");
			if (impact) highlight = { hit: impact, until: now + 900 };
			if (
				events.some(
					(event) =>
						event.type === "down" ||
						(event.type === "hit" &&
							(event.injury === "broken" || event.injury === "destroyed")),
				)
			) {
				hitStopUntil = now + 80;
				prompt = true;
				slowUntil = hitStopUntil + 1000;
			} else if (
				events.some(
					(event) =>
						event.type === "resolve" &&
						(event.morale === "rout" || event.morale === "yield"),
				)
			) {
				prompt = true;
				slowUntil = now + 1000;
			}
			if (events.length) paint(events);
			else if (needsPaint || combat.tick !== scene.tick) paint();
		} else if (needsPaint) {
			paint();
		}
		requestAnimationFrame(frame);
	}

	reset(seed);
	requestAnimationFrame(frame);
}
