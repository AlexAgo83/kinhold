import {
	type CampRecord,
	campsAt,
	type RegionSummary,
	ruinsOf,
	tierOf,
} from "../sim/history/camp";
import { worldYears } from "../sim/history/world";
import {
	fieldSide,
	type ResourceFields,
	stepsPerYear,
} from "../sim/world/resource-fields";
import type { PlainMessage, Translator } from "../ui/catalogs/format-message";
import { element } from "../ui/dom";
import { startHistory } from "./history-run";
import type { HistoryProgress } from "./history-worker";

/**
 * The camps of the Studio's History view (slice 4 of docs/design/world-history.md): the history of the whole map is
 * lived in a worker while the page shows how far it is, with the camps and ruins standing at the last step; then
 * the slider shows any year. A mini map sits in the panel and the layer paints the same marks on the main map.
 */

type Message = PlainMessage;
const side = 280;
export const tierColour = {
	camp: "#c9a24a",
	hamlet: "#d9742e",
	village: "#a8301e",
};

export type Marks = {
	camps: { cell: number; size: number }[];
	ruins: number[];
	ties: [number, number][];
};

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
	for (const tier of ["camp", "hamlet", "village"] as const) {
		const dot = element("span", "", "● ");
		dot.style.color = tierColour[tier];
		legend.append(dot, `${msg(`historyTier_${tier}` as Message)} · `);
	}
	legend.append(`✕ ${msg("historyRuins")} · ┄ ${msg("historyTie")}`);
	root.append(
		element("h4", "", msg("historyCamps")),
		map,
		progressLine,
		summary,
		legend,
	);
	let seed = -1;
	let stop: (() => void) | undefined;
	let progress: HistoryProgress | undefined;
	let done: { summary: RegionSummary; ms: number } | undefined;
	let step = 0;
	let background: HTMLCanvasElement | undefined;
	let backgroundFor: ResourceFields | undefined;

	function build(forSeed: number) {
		seed = forSeed;
		stop?.();
		progress = undefined;
		done = undefined;
		stop = startHistory(
			seed,
			worldYears,
			(now) => {
				progress = now;
				redraw();
			},
			(finished) => {
				done = { summary: finished.summary, ms: finished.ms };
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
			return {
				camps: camps.map((camp) => ({ cell: camp.cell, size: camp.size })),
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
				});
		return {
			camps,
			ruins: progress ? Array.from(progress.ruins) : [],
			ties: [],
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
			context.fillStyle = tierColour[tierOf(camp.size)];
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
