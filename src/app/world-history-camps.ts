import {
	type CampRecord,
	campsAt,
	type RegionSummary,
	ruinsOf,
	tierOf,
} from "../sim/history/camp";
import { readDelta } from "../sim/history/delta";
import {
	absent,
	banditOpinion,
	factionKeys,
	type Politics,
	pairs,
} from "../sim/history/faction";
import { worldYears } from "../sim/history/world";
import {
	fieldSide,
	type ResourceFields,
	stepsPerYear,
} from "../sim/world/resource-fields";
import type { PlainMessage, Translator } from "../ui/catalogs/format-message";
import { element } from "../ui/dom";
import { studioSegments } from "../ui/studio-controls";
import { readSave } from "./ford-save";
import { startHistory } from "./history-run";
import type { HistoryProgress } from "./history-worker";

/**
 * The camps of the Studio's History view (slice 4 of docs/design/world-history.md): the history of the whole map is
 * lived in a worker while the page shows how far it is, with the camps and ruins standing at the last step; then
 * the slider shows any year. A mini map sits in the panel and the layer paints the same marks on the main map.
 */

type Message = PlainMessage;
const side = 280;
const tierColour = {
	camp: "#c9a24a",
	hamlet: "#d9742e",
	village: "#a8301e",
};

/** The colours of the factions, from their costumes (docs/design/faction-costumes.md), the teal of the Gleaners' seam standing for their dust grey, which the ground would hide. */
const factionColour = ["#9a4a32", "#c8783f", "#3f8f8a", "#7f9a3c"];
const banditColour = "#3a3a3a";

export type Marks = {
	camps: { cell: number; size: number; colour: string; territory: boolean }[];
	ruins: number[];
	ties: [number, number][];
	/** Tributes standing, wars of the last years and raids of the last two, as pairs of cells. */
	tributes: [number, number][];
	wars: [number, number][];
	raids: [number, number][];
};

type Mode = "camps" | "factions";

export function campsPanel(
	translator: Translator,
	redraw: () => void,
	getFields: () => ResourceFields | undefined,
) {
	const msg = (key: Message) => translator.formatMessage(key);
	const root = element("div", "kf-world__camps");
	const map = element("canvas", "kf-world__chart");
	map.width = side;
	map.height = side;
	map.style.height = "auto";
	map.setAttribute("role", "img");
	map.setAttribute("aria-label", msg("historyCampsMap"));
	const progressLine = element("p", "kf-world__note");
	const summary = element("p", "kf-world__note");
	const legend = element("p", "kf-world__note");
	/** The legend follows the map: tiers by size, or the four factions, the bandits and the lines of the politics. */
	function renderLegend(forMode: Mode) {
		legend.replaceChildren();
		const entries: [string, string][] =
			forMode === "camps"
				? (["camp", "hamlet", "village"] as const).map((tier) => [
						tierColour[tier],
						msg(`historyTier_${tier}` as Message),
					])
				: [
						...factionKeys.map((key, index): [string, string] => [
							factionColour[index] as string,
							msg(`historyFaction_${key}` as Message),
						]),
						[banditColour, msg("historyBandits")],
					];
		for (const [colour, name] of entries) {
			const dot = element("span", "", "● ");
			dot.style.color = colour;
			legend.append(dot, `${name} · `);
		}
		legend.append(
			forMode === "camps"
				? `✕ ${msg("historyRuins")} · ┄ ${msg("historyTie")}`
				: `✕ ${msg("historyRuins")} · ${msg("historyLines")}`,
		);
	}
	renderLegend("camps");
	let mode: Mode = "camps";
	const modes = studioSegments<Mode>(
		translator,
		"historyMode",
		[
			["camps", msg("historyMode_camps")],
			["factions", msg("historyMode_factions")],
		],
		mode,
		(value) => {
			mode = value;
			renderLegend(value);
			redraw();
		},
	);
	const power = element("canvas", "kf-world__chart");
	power.width = side;
	power.height = 90;
	power.style.height = "auto";
	power.setAttribute("role", "img");
	power.setAttribute("aria-label", msg("historyPower"));
	const politicsLine = element("p", "kf-world__note");
	const saveLine = element("p", "kf-world__note");
	root.append(
		element("h4", "", msg("historyCamps")),
		modes.root,
		map,
		progressLine,
		summary,
		legend,
		element("h4", "", msg("historyPower")),
		power,
		politicsLine,
		element("h4", "", msg("historySaveDelta")),
		saveLine,
	);
	let seed = -1;
	let stop: (() => void) | undefined;
	let progress: HistoryProgress | undefined;
	let done: { summary: RegionSummary; ms: number } | undefined;
	let step = 0;
	let politics: Politics | undefined;
	let background: HTMLCanvasElement | undefined;
	let backgroundFor: ResourceFields | undefined;

	function build(forSeed: number) {
		seed = forSeed;
		stop?.();
		progress = undefined;
		done = undefined;
		politics = undefined;
		stop = startHistory(
			seed,
			worldYears,
			(now) => {
				progress = now;
				redraw();
			},
			(finished) => {
				done = { summary: finished.summary, ms: finished.ms };
				politics = finished.politics;
				redraw();
			},
		);
	}

	/** What stands at the shown step: the finished history's, or while it runs the last step reported. */
	function marks(): Marks {
		if (done) {
			const at = Math.min(step, done.summary.step);
			const records: readonly CampRecord[] = done.summary.camps;
			const camps = campsAt(done.summary, at);
			const year = Math.min(worldYears, Math.floor(at / stepsPerYear));
			const factions = mode === "factions" && politics !== undefined;
			const cellOf = (camp: number) => (records[camp] as CampRecord).cell;
			const lines = (
				list: { from: number; to: number }[],
			): [number, number][] =>
				list.map((line) => [cellOf(line.from), cellOf(line.to)]);
			return {
				camps: camps.map((camp) => {
					const opinion = factions
						? ((politics as Politics).opinion[camp.index] as Uint8Array)[year]
						: absent;
					const colour =
						opinion === undefined || opinion === absent
							? tierColour[tierOf(camp.size)]
							: opinion === banditOpinion
								? banditColour
								: (factionColour[opinion] as string);
					return {
						cell: camp.cell,
						size: camp.size,
						colour,
						territory: factions && opinion !== banditOpinion,
					};
				}),
				tributes: factions
					? lines(
							(politics as Politics).tributes
								.filter((t) => t.start <= year && (t.end < 0 || t.end > year))
								.map((t) => ({ from: t.from, to: t.to })),
						)
					: [],
				wars: factions
					? lines(
							(politics as Politics).wars
								.filter((w) => w.year <= year && w.year > year - 8)
								.map((w) => ({ from: w.a, to: w.b })),
						)
					: [],
				raids: factions
					? lines(
							(politics as Politics).raids
								.filter((r) => r.year <= year && r.year > year - 3)
								.slice(0, 24),
						)
					: [],
				ruins: ruinsOf(done.summary)
					.filter((ruin) => ruin.endStep <= at)
					.map((ruin) => ruin.cell),
				ties: camps
					.filter((camp) => camp.parent >= 0)
					.map((camp): [number, number] => [
						camp.cell,
						(records[camp.parent] as CampRecord).cell,
					]),
			};
		}
		const camps: Marks["camps"] = [];
		if (progress)
			for (let i = 0; i < progress.standing.length; i += 2)
				camps.push({
					cell: progress.standing[i] as number,
					size: progress.standing[i + 1] as number,
					colour: tierColour[tierOf(progress.standing[i + 1] as number)],
					territory: false,
				});
		return {
			camps,
			ruins: progress ? Array.from(progress.ruins) : [],
			ties: [],
			tributes: [],
			wars: [],
			raids: [],
		};
	}

	const pixel = (cell: number) => {
		const scale = side / fieldSide;
		return {
			x: ((cell % fieldSide) + 0.5) * scale,
			y: (Math.floor(cell / fieldSide) + 0.5) * scale,
		};
	};

	function ground(fields: ResourceFields | undefined) {
		if (!fields) return undefined;
		if (background && backgroundFor === fields) return background;
		background = element("canvas");
		background.width = side;
		background.height = side;
		backgroundFor = fields;
		const context = background.getContext("2d");
		if (!context) return background;
		const scale = side / fieldSide;
		const { capacity } = fields;
		for (let y = 0; y < fieldSide; y++)
			for (let x = 0; x < fieldSide; x++) {
				const cell = y * fieldSide + x;
				const water = capacity.water[cell] as number;
				const game = capacity.game[cell] as number;
				if (water >= 3000) context.fillStyle = "#6fa0c8";
				else if (game === 0) context.fillStyle = "#c9c2b0";
				else
					context.fillStyle = `rgba(106, 143, 58, ${0.15 + Math.min(1, game / 1800) * 0.55})`;
				context.fillRect(x * scale, y * scale, scale + 0.5, scale + 0.5);
			}
		return background;
	}

	/** What the live save changed in this history: people killed in play and the camp joined. */
	function drawDelta() {
		const stored = readSave()?.history;
		if (!stored) {
			saveLine.textContent = msg("historyDeltaNone");
			return;
		}
		const { delta, applies } = readDelta(stored);
		saveLine.textContent = `${msg("historyDeltaKilled")} ${delta.killed.length} · ${msg("historyDeltaJoined")} ${delta.joined >= 0 ? delta.joined : "-"}${applies ? "" : ` · ${msg("historyDeltaStale")}`}`;
	}

	/** The people of each faction over the thousand years, stacked, with the shown year marked. */
	function drawPower() {
		const context = power.getContext("2d");
		if (!context) return;
		context.clearRect(0, 0, side, power.height);
		power.hidden = mode !== "factions" || !politics;
		politicsLine.hidden = power.hidden;
		if (!politics || mode !== "factions") return;
		let top = 1;
		for (let year = 0; year <= politics.years; year++) {
			let sum = politics.bandits[year] as number;
			for (let f = 0; f < 4; f++) sum += politics.power[year * 4 + f] as number;
			if (sum > top) top = sum;
		}
		const wide = side / politics.years;
		for (let year = 0; year < politics.years; year++) {
			let floor = power.height;
			for (let f = 0; f < 4; f++) {
				const part =
					((politics.power[year * 4 + f] as number) / top) * (power.height - 4);
				context.fillStyle = factionColour[f] as string;
				context.fillRect(year * wide, floor - part, wide + 0.5, part);
				floor -= part;
			}
		}
		const year = Math.min(politics.years, Math.floor(step / stepsPerYear));
		context.fillStyle = "#1c1c1c";
		context.fillRect(year * wide, 0, 1.5, power.height);
		const name = (f: number) =>
			msg(`historyFaction_${factionKeys[f]}` as Message);
		const fallen = politics.empires.filter(
			(e) => e.fall >= 0 && e.fall <= year,
		);
		const standing = politics.empires.filter(
			(e) => e.rise <= year && (e.fall < 0 || e.fall > year),
		);
		const allies = pairs
			.filter((_, bit) => ((politics?.alliances[year] as number) >> bit) & 1)
			.map(([a, b]) => `${name(a)} + ${name(b)}`);
		const empireText = (list: typeof standing, label: Message) =>
			list.length
				? `${msg(label)}: ${list.map((e) => `${name(e.faction)} ${e.rise}${e.fall >= 0 ? ` → ${e.fall}` : ""}`).join(", ")}`
				: "";
		politicsLine.textContent = [
			empireText(standing, "historyEmpireStanding"),
			empireText(fallen, "historyEmpireFallen"),
			allies.length ? `${msg("historyAllies")}: ${allies.join(", ")}` : "",
			`${msg("historyBandits")}: ${politics.bandits[year]}`,
		]
			.filter(Boolean)
			.join(" · ");
	}

	function draw() {
		const context = map.getContext("2d");
		if (!context) return;
		context.clearRect(0, 0, side, side);
		const base = ground(getFields());
		if (base) context.drawImage(base, 0, 0);
		const shown = marks();
		context.strokeStyle = "#5a4a30";
		context.setLineDash([3, 3]);
		for (const [from, to] of shown.ties) {
			const a = pixel(from);
			const b = pixel(to);
			context.beginPath();
			context.moveTo(a.x, a.y);
			context.lineTo(b.x, b.y);
			context.stroke();
		}
		context.setLineDash([]);
		for (const [list, colour, width] of [
			[shown.tributes, "#6b4e16", 1],
			[shown.wars, "#b3261e", 1.5],
			[shown.raids, "#222222", 1],
		] as const) {
			context.strokeStyle = colour;
			context.lineWidth = width;
			for (const [from, to] of list) {
				const a = pixel(from);
				const b = pixel(to);
				context.beginPath();
				context.moveTo(a.x, a.y);
				context.lineTo(b.x, b.y);
				context.stroke();
			}
		}
		context.strokeStyle = "#4a4a4a";
		context.lineWidth = 1.5;
		for (const cell of shown.ruins) {
			const at = pixel(cell);
			context.beginPath();
			context.moveTo(at.x - 2.5, at.y - 2.5);
			context.lineTo(at.x + 2.5, at.y + 2.5);
			context.moveTo(at.x + 2.5, at.y - 2.5);
			context.lineTo(at.x - 2.5, at.y + 2.5);
			context.stroke();
		}
		context.lineWidth = 1;
		let people = 0;
		for (const camp of shown.camps) {
			people += camp.size;
			const at = pixel(camp.cell);
			context.fillStyle = camp.colour;
			context.strokeStyle = "#2a2118";
			context.beginPath();
			context.arc(at.x, at.y, 1.5 + Math.sqrt(camp.size) * 0.5, 0, Math.PI * 2);
			context.fill();
			context.stroke();
		}
		const year = done
			? worldYears
			: Math.floor((progress?.step ?? 0) / stepsPerYear);
		if (done)
			progressLine.textContent = `${msg("historyDoneIn")} ${(done.ms / 1000).toFixed(1)} s`;
		else if (progress) {
			const left = Math.ceil(
				((progress.ms / progress.step) * (progress.total - progress.step)) /
					1000,
			);
			progressLine.textContent = `${msg("historyComputing")} ${year} / ${worldYears} · ${left} s ${msg("historyLeft")}`;
		} else progressLine.textContent = msg("historyStarting");
		summary.textContent = `${msg("historyCamps")} ${shown.camps.length} · ${msg("historyInhabitants")} ${people} · ${msg("historyRuins")} ${shown.ruins.length}`;
		drawPower();
		drawDelta();
		map.dataset.camps = `${shown.camps.length}:${people}:${shown.ruins.length}:${year}`;
	}

	return {
		root,
		marks,
		update(forSeed: number, forStep: number) {
			if (seed !== forSeed) build(forSeed);
			step = forStep;
			draw();
		},
	};
}
