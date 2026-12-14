import {
	ageOf,
	alive,
	type BiographyLine,
	biography,
	type CampHistory,
	chooseSite,
	longestLived,
	roleNames,
	runCamp,
} from "../sim/history/people";
import { resourceFields, stepsPerYear } from "../sim/world/resource-fields";
import type { PlainMessage, Translator } from "../ui/catalogs/format-message";
import { element } from "../ui/dom";
import { settingButton } from "../ui/settings-stepper";

/**
 * The people layer of the Studio's History view (slice 2 of docs/design/world-history.md): one camp near the centre of
 * the map lives its years from founders, and the panel shows its population over time, who is alive at the slider's
 * year, and the biography of its longest-lived people.
 */

type Message = PlainMessage;
const years = 1000;
const chartWidth = 280;
const chartHeight = 80;
/** The plan's cell near the origin, where the camp is looked for. */
const near = 128 * 256 + 80;

export function peoplePanel(translator: Translator) {
	const msg = (key: Message) => translator.formatMessage(key);
	const root = element("div", "kf-world__people");
	const chart = element("canvas", "kf-world__chart");
	chart.width = chartWidth;
	chart.height = chartHeight;
	chart.setAttribute("role", "img");
	chart.setAttribute("aria-label", msg("historyPopulation"));
	const summary = element("p", "kf-world__note");
	const choices = element("div", "kf-models__segments");
	const lines = element("ol", "kf-world__bio");
	root.append(
		element("h4", "", msg("historyPeople")),
		chart,
		summary,
		choices,
		lines,
	);
	let seed = -1;
	let camp: CampHistory | undefined;
	let person = 0;
	let step = 0;

	function build(forSeed: number) {
		seed = forSeed;
		const fields = resourceFields(seed, { column: 70, row: 118, size: 21 });
		camp = runCamp(seed, fields, chooseSite(fields, near, 8), years);
		const elders = longestLived(camp, 5);
		person = elders[0] ?? 0;
		choices.replaceChildren(
			...elders.map((id) =>
				settingButton(`${msg("historyPerson")} ${id + 1}`, () => {
					person = id;
					draw();
				}),
			),
		);
	}

	const line = (entry: BiographyLine) => {
		const year = Math.floor(Math.abs(entry.step) / stepsPerYear);
		const when = `${msg("historyYear")} ${entry.step < 0 ? "-" : ""}${year}`;
		const detail =
			entry.kind === "role"
				? ` ${msg(`historyRole_${roleNames[entry.detail]}` as Message)}`
				: entry.kind === "died"
					? ` (${msg(`historyCause_${["alive", "age", "hunger", "fight", "left"][entry.detail]}` as Message)})`
					: entry.kind === "child"
						? ` ${entry.detail + 1}`
						: "";
		return `${when}: ${msg(`historyBio_${entry.kind}` as Message)}${detail}`;
	};

	function draw() {
		const context = chart.getContext("2d");
		if (!context || !camp) return;
		context.clearRect(0, 0, chartWidth, chartHeight);
		let peak = 1;
		for (const count of camp.series) if (count > peak) peak = count;
		context.fillStyle = "#6a8f3a";
		// The chart spans the camp's life (at least a century), not always the whole thousand years.
		const span =
			camp.extinctStep >= 0
				? Math.min(
						years,
						Math.max(100, Math.ceil(camp.extinctStep / stepsPerYear) + 10),
					)
				: years;
		for (let year = 0; year < span; year++) {
			const count = camp.series[year * stepsPerYear] as number;
			const height = (count / peak) * (chartHeight - 4);
			context.fillRect(
				(year / span) * chartWidth,
				chartHeight - height,
				Math.max(1, chartWidth / span),
				height,
			);
		}
		const x = Math.min(
			chartWidth - 1,
			(step / (span * stepsPerYear)) * chartWidth,
		);
		context.fillStyle = "#9a3a1a";
		context.fillRect(x, 0, 1.5, chartHeight);
		const living = camp.series[Math.min(step, camp.series.length - 1)] ?? 0;
		summary.textContent = `${msg("historyAlive")} ${living} · ${msg("historyPeak")} ${peak}${camp.extinctStep >= 0 ? ` · ${msg("historyExtinct")} ${Math.floor(camp.extinctStep / stepsPerYear)}` : ""}`;
		const entries = biography(camp, person).filter(
			(entry) => entry.step <= step,
		);
		lines.replaceChildren(
			...entries.map((entry) => element("li", "", line(entry))),
		);
	}

	return {
		root,
		/** Redraws the panel for the world seed and the step of the slider. */
		update(forSeed: number, forStep: number) {
			if (seed !== forSeed) build(forSeed);
			step = forStep;
			draw();
		},
		/** Counts for the capture readout. */
		dataset() {
			return camp ? `${camp.count}:${camp.extinctStep}` : "";
		},
	};
}
