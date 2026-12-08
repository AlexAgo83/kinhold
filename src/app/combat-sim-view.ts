import "./combat-sim.css";
import type { Stance, Weapon } from "../sim/combat";
import type { PlainMessage, Translator } from "../ui/catalogs/format-message";
import { element } from "../ui/dom";
import { settingButton } from "../ui/settings-stepper";
import { studioSegments } from "../ui/studio-controls";
import {
	batch,
	combatSim,
	defaultSim,
	type HostileKind,
	type SimCamp,
	type SimConfig,
	type SimReadout,
	simStep,
} from "./combat-sim";
import { drawSim, type SimOverlays } from "./combat-sim-canvas";

type Message = PlainMessage;

/** The Studio's Combat tab: two camps fought out with the real combat code, a canvas, readouts and a batch. */
export function combatSimView(
	translator: Translator,
	theme: () => "parchment" | "dusk",
) {
	const msg = (key: Message) => translator.formatMessage(key);
	const root = element("section", "kf-sim");
	const config: SimConfig = defaultSim();
	let sim = combatSim(config);
	let running = false;
	let speed = 2;
	let carry = 0;
	let last = 0;
	const overlays: SimOverlays = {
		cursors: true,
		places: true,
		threat: false,
		health: true,
	};

	const number = new Intl.NumberFormat(translator.locale, {
		maximumFractionDigits: 2,
	});
	const row = (label: string, value: HTMLElement | string) => {
		const line = element("div", "kf-sim__row");
		const output =
			typeof value === "string" ? element("output", "", value) : value;
		line.append(element("span", "", label), output);
		return { line, output };
	};
	const choice = <Value extends string | number>(
		label: Message,
		options: readonly (readonly [Value, string])[],
		initial: Value,
		change: (value: Value) => void,
	) => {
		const group = studioSegments<Value>(
			translator,
			label,
			options,
			initial,
			(value) => {
				change(value);
				reset();
			},
		);
		const line = row(msg(label), group.root).line;
		return Object.assign(line, { group });
	};
	const field = (
		label: Message,
		min: number,
		max: number,
		value: number,
		change: (n: number) => void,
	) => {
		const input = element("input");
		input.type = "number";
		input.min = String(min);
		input.max = String(max);
		input.value = String(value);
		input.addEventListener("change", () => {
			const next = Math.min(
				max,
				Math.max(min, Math.round(Number(input.value)) || min),
			);
			input.value = String(next);
			change(next);
			reset();
		});
		return row(msg(label), input).line;
	};

	const camp = (title: Message, target: SimCamp) => {
		const box = element("div", "kf-sim__camp kf-paper");
		box.append(element("h3", "", msg(title)));
		const weapons: readonly (readonly [Weapon, string])[] = [
			["sword", msg("simSword")],
			["knife", msg("simKnife")],
			["fists", msg("simFists")],
		];
		box.append(
			field("simCount", 1, 20, target.count, (n) => {
				target.count = n;
			}),
			choice("simWeapon", weapons, target.weapon, (value) => {
				target.weapon = value;
			}),
			field("simMelee", 1, 100, target.melee, (n) => {
				target.melee = n;
			}),
			choice(
				"simStance",
				[
					["attack", msg("simAttack")],
					["hold", msg("simHold")],
					["flee", msg("simFlee")],
				] as readonly (readonly [Stance, string])[],
				target.stance,
				(value) => {
					target.stance = value;
				},
			),
		);
		return box;
	};

	const left = element("aside", "kf-sim__camps");
	const companyBox = camp("simCompany", config.company);
	const hostileBox = camp("simHostile", config.hostile);
	const hostileKind = choice(
		"simType",
		[
			["bandit", msg("simBandit")],
			["wolf", msg("simWolf")],
			["mixed", msg("simMixed")],
		] as readonly (readonly [HostileKind, string])[],
		config.hostile.kind,
		(value) => {
			config.hostile.kind = value;
		},
	);
	hostileBox.insertBefore(hostileKind, hostileBox.children[2] ?? null);
	const settings = element("div", "kf-sim__settings kf-paper");
	settings.append(
		element("h3", "", msg("simSettings")),
		field("simSeed", 0, 999999, config.seed, (n) => {
			config.seed = n;
		}),
		row(msg("simTerrain"), msg("simFlat")).line,
		field("simDistance", 4, 40, config.distance, (n) => {
			config.distance = n;
		}),
	);
	const presets = element("div", "kf-sim__presets");
	const kinds: HostileKind[] = ["bandit", "wolf", "mixed"];
	const preset = (label: Message, kind: HostileKind) =>
		settingButton(msg(label), () =>
			hostileKind.group.buttons[kinds.indexOf(kind)]?.click(),
		);
	presets.append(
		preset("simPresetMelee", "bandit"),
		preset("simPresetWolves", "wolf"),
		preset("simPresetMixed", "mixed"),
	);
	left.append(companyBox, hostileBox, settings, presets);

	const stage = element("div", "kf-sim__stage");
	const canvas = element("canvas", "kf-sim__canvas");
	canvas.width = 900;
	canvas.height = 600;
	canvas.setAttribute("role", "img");
	canvas.setAttribute("aria-label", msg("simCanvas"));
	const bar = element("div", "kf-sim__overlays");
	bar.append(element("span", "", msg("simTopView")));
	for (const [key, label] of [
		["cursors", "simCursors"],
		["places", "simPlaces"],
		["threat", "simThreat"],
		["health", "simHealth"],
	] as const) {
		const button = settingButton(msg(label), () => {
			overlays[key] = !overlays[key];
			button.setAttribute("aria-pressed", String(overlays[key]));
			draw();
		});
		button.setAttribute("aria-pressed", String(overlays[key]));
		bar.append(button);
	}
	stage.append(canvas, bar);

	const reading = element("aside", "kf-sim__reading kf-paper");
	const state = element("p", "kf-sim__state");
	const rows = {
		duration: row(msg("simDuration"), ""),
		company: row(msg("simCompanyStanding"), ""),
		hostile: row(msg("simHostileStanding"), ""),
		switches: row(msg("simSwitches"), ""),
		circling: row(msg("simCircling"), ""),
		overlap: row(msg("simOverlap"), ""),
		duels: row(msg("simDuels"), ""),
		companyDamage: row(msg("simCompanyDamage"), ""),
		hostileDamage: row(msg("simHostileDamage"), ""),
	};
	reading.append(
		element("h3", "", msg("simReading")),
		state,
		rows.duration.line,
		rows.company.line,
		rows.hostile.line,
		element("h3", "", msg("simQuality")),
		rows.switches.line,
		rows.circling.line,
		rows.overlap.line,
		rows.duels.line,
		element("h3", "", msg("simDamage")),
		rows.companyDamage.line,
		rows.hostileDamage.line,
	);

	const transport = element("footer", "kf-sim__transport");
	const launch = settingButton(msg("simLaunch"), () => {
		running = true;
		sync();
	});
	const pause = settingButton(msg("simPause"), () => {
		running = !running;
		sync();
	});
	const once = settingButton(msg("simStepOnce"), () => {
		running = false;
		sim.step();
		sync();
	});
	const again = settingButton(msg("simSameSeed"), () => {
		reset();
		running = true;
		sync();
	});
	const speeds = studioSegments<number>(
		translator,
		"simSpeed",
		[
			[1, "×1"],
			[2, "×2"],
			[3, "×3"],
		],
		speed,
		(value) => {
			speed = value;
		},
	);
	const batchButton = settingButton(msg("simBatch"), () => {
		batchResult.textContent = msg("simBatchRunning");
		// A frame later, so the label shows before the fights block the page.
		setTimeout(() => {
			const result = batch(config, 50);
			batchResult.textContent = `${msg("simBatchWins")} ${number.format(Math.round(result.winRate * 100))} % · ${msg("simBatchMean")} ${number.format(Math.round(result.meanSeconds))} s`;
		}, 20);
	});
	const batchResult = element("span", "kf-sim__batch", msg("simBatchNone"));
	transport.append(
		launch,
		pause,
		once,
		again,
		element("span", "", msg("simSpeed")),
		speeds.root,
		batchButton,
		batchResult,
	);

	root.append(left, stage, reading, transport);

	function format(read: SimReadout) {
		const clock = (seconds: number) =>
			`${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
		state.textContent = read.over
			? msg(read.winner === "company" ? "simWonCompany" : "simWonHostile")
			: msg(
					running ? "simRunning" : read.seconds > 0 ? "simPaused" : "simReady",
				);
		rows.duration.output.textContent = clock(read.seconds);
		rows.company.output.textContent = `${read.companyStanding} / ${config.company.count}`;
		rows.hostile.output.textContent = `${read.hostileStanding} / ${config.hostile.count}`;
		rows.switches.output.textContent = String(read.switches);
		rows.circling.output.textContent = `${number.format(read.circling)} s`;
		rows.overlap.output.textContent = `${number.format(read.overlap)} m`;
		rows.duels.output.textContent = String(read.duels);
		rows.companyDamage.output.textContent = String(read.companyDamage);
		rows.hostileDamage.output.textContent = String(read.hostileDamage);
		canvas.dataset.simSeconds = number.format(read.seconds);
		canvas.dataset.simStanding = `${read.companyStanding}/${read.hostileStanding}`;
	}
	function draw() {
		drawSim(canvas, sim, overlays, theme());
	}
	function sync() {
		pause.textContent = msg(running ? "simPause" : "simResume");
		format(sim.readout());
		draw();
	}
	function reset() {
		sim = combatSim(config);
		running = false;
		carry = 0;
		sync();
	}
	function frame(time: number) {
		if (root.isConnected && running) {
			carry += ((time - last) / 1000) * speed;
			last = time;
			let steps = 0;
			while (carry >= simStep && steps < 30) {
				sim.step();
				carry -= simStep;
				steps += 1;
				if (sim.readout().over) running = false;
			}
			sync();
		}
		last = time;
		requestAnimationFrame(frame);
	}
	requestAnimationFrame(frame);
	sync();
	return { root, redraw: draw, config: () => config };
}
