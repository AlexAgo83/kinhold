import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { type ViewState, viewLine } from "./view-line";

export function hudPanel(className: string, edge: string) {
	const root = element("section", `kf-hud-panel kf-paper ${className}`);
	root.dataset.edge = edge;
	return root;
}

function heading(title: string, aside: string) {
	const header = element("header", "kf-hud-heading");
	const meta = element("span", "", aside);
	header.append(element("h2", "", title), meta);
	return { header, meta };
}

const performanceRows = [
	["terrain", "hudTerrain"],
	["grass", "hudGrass"],
	["trees", "hudTrees"],
	["flora", "hudFlora"],
	["characters", "hudCharacters"],
	["shadows", "hudShadows"],
	["post", "hudPostProcessing"],
	["streaming", "hudTileStreaming"],
] as const;

export type PerformanceSample = {
	frames: { age: number; frame: number }[];
	median: number;
	p95: number;
	cpu: number;
	gpu: number | null;
	systems: Record<
		(typeof performanceRows)[number][0],
		{
			cpu: number;
			draws: number;
			instances: number;
		}
	>;
};

export function performancePanel({ locale, formatMessage }: Translator) {
	const root = hudPanel("kf-hud-performance", "top");
	root.hidden = true;
	const { header, meta } = heading(formatMessage("hudPerformance"), "");
	const totals = element("div", "kf-hud-totals");
	const graph = element("canvas", "kf-hud-graph");
	graph.width = 300;
	graph.height = 48;
	graph.setAttribute("aria-label", formatMessage("hudFrameGraph"));
	const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	const count = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
	const formatMs = (value: number) =>
		formatMessage("hudMilliseconds", {
			value: number.format(Math.max(0, value)),
		});
	const table = element("table", "kf-hud-costs");
	table.setAttribute("aria-label", formatMessage("hudSystemCosts"));
	const columns = table.createTHead().insertRow();
	for (const key of [
		"hudSystem",
		"hudCpu",
		"hudDraws",
		"hudInstances",
	] as const) {
		const cell = element("th", "", formatMessage(key));
		cell.scope = "col";
		columns.append(cell);
	}
	const body = table.createTBody();
	const rows = performanceRows.map(([system, key]) => {
		const row = body.insertRow();
		const name = element("th", "", formatMessage(key));
		name.scope = "row";
		row.append(name);
		return {
			system,
			cpu: row.insertCell(),
			draws: row.insertCell(),
			instances: row.insertCell(),
		};
	});
	// The seed and the camera as one line to paste with a screenshot, so the scene can be reproduced.
	const place = element("div", "kf-hud-view");
	const placeText = element("code", "kf-hud-view-text");
	const copy = element(
		"button",
		"kf-hud-view-copy",
		formatMessage("hudCopyView"),
	);
	copy.type = "button";
	let line = "";
	copy.addEventListener("click", () => {
		if (line) void navigator.clipboard?.writeText(line);
	});
	place.append(placeText, copy);
	root.append(header, totals, graph, table, place);
	const context = graph.getContext("2d");
	return {
		root,
		update(wanted: boolean, sample?: PerformanceSample, view?: ViewState) {
			root.hidden = !wanted;
			if (!wanted || !sample) return;
			if (view) {
				line = viewLine(view);
				placeText.textContent = line;
			}
			meta.textContent = formatMessage("hudFrameSummary", {
				median: formatMs(sample.median),
				p95: formatMs(sample.p95),
			});
			totals.textContent = formatMessage("hudCpuGpu", {
				cpu: formatMs(sample.cpu),
				gpu:
					sample.gpu === null
						? formatMessage("hudUnavailable")
						: formatMs(sample.gpu),
			});
			for (const { system, cpu, draws, instances } of rows) {
				const cost = sample.systems[system];
				cpu.textContent = formatMs(cost.cpu);
				draws.textContent = count.format(cost.draws);
				instances.textContent = count.format(cost.instances);
			}
			if (!context) return;
			const style = getComputedStyle(root);
			const limit = sample.frames.reduce(
				(max, { frame }) => Math.max(max, frame),
				32,
			);
			const y = (ms: number) =>
				graph.height - 2 - (ms / limit) * (graph.height - 4);
			context.clearRect(0, 0, graph.width, graph.height);
			context.strokeStyle = style.getPropertyValue("--ink-muted").trim();
			context.setLineDash([3, 3]);
			context.beginPath();
			context.moveTo(0, y(16));
			context.lineTo(graph.width, y(16));
			context.stroke();
			context.setLineDash([]);
			context.strokeStyle = style.getPropertyValue("--ink").trim();
			context.beginPath();
			sample.frames.forEach(({ age, frame }, index) => {
				const x = (1 - age / 5000) * (graph.width - 1);
				if (index === 0) context.moveTo(x, y(frame));
				else context.lineTo(x, y(frame));
			});
			context.stroke();
		},
	};
}

export type JournalEntry = {
	/** The game day, from 1. */
	day: number;
	hour: number;
	/** The member the line is about, when there is one. */
	who?: (formatMessage: Translator["formatMessage"]) => string;
	alert?: boolean;
	message:
		| PlainMessage
		| ((formatMessage: Translator["formatMessage"]) => string);
	point: { x: number; y: number };
};

export function fieldJournal(
	{ formatMessage }: Translator,
	go: (point: JournalEntry["point"]) => void,
) {
	const root = hudPanel("kf-hud-journal", "bottom");
	const { header } = heading(
		formatMessage("hudJournal"),
		formatMessage("hudJournalHint"),
	);
	const entries = element("div", "kf-hud-entries");
	const toggle = element("button", "kf-hud-journal__toggle");
	toggle.type = "button";
	toggle.setAttribute("aria-expanded", "false");
	toggle.setAttribute("aria-label", formatMessage("journalOpen"));
	toggle.textContent = formatMessage("journalOpenMark");
	toggle.addEventListener("click", () => {
		const open = root.toggleAttribute("data-open");
		toggle.setAttribute("aria-expanded", String(open));
		toggle.textContent = formatMessage(
			open ? "journalCloseMark" : "journalOpenMark",
		);
	});
	header.append(toggle);
	root.append(header, entries);
	return {
		root,
		update(events: readonly JournalEntry[]) {
			entries.replaceChildren(
				...events.map(({ hour, message, point }, index) => {
					const row = element("button", "kf-btn kf-hud-row");
					row.type = "button";
					row.style.setProperty("--row-delay", `${index * 60}ms`);
					row.append(
						element("span", "", formatMessage("hudEventHour", { hour })),
						element(
							"span",
							"",
							typeof message === "string"
								? formatMessage(message)
								: message(formatMessage),
						),
					);
					if (message === "hudEventPackSeen") row.dataset.alert = "true";
					row.addEventListener("click", () => go(point));
					return row;
				}),
			);
		},
	};
}

type Point = { x: number; y: number; visible: boolean };

export function waypointOverlay({ locale, formatMessage }: Translator) {
	const number = new Intl.NumberFormat(locale);
	const root = element("div", "kf-hud-waypoints");
	root.setAttribute("aria-label", formatMessage("hudWaypoints"));
	const dots: HTMLSpanElement[] = [];
	return {
		root,
		/** One numbered bubble per stop of every route given; each route starts where its member stands. */
		update(routes: readonly (readonly Point[])[]) {
			const stops = routes.flatMap((points) =>
				points.slice(1).map((to, index) => ({ to, label: index + 1 })),
			);
			while (dots.length > stops.length) dots.pop()?.remove();
			for (let index = dots.length; index < stops.length; index++) {
				const dot = element("span", "kf-hud-waypoint");
				root.append(dot);
				dots.push(dot);
			}
			for (const [index, dot] of dots.entries()) {
				const stop = stops[index];
				if (!stop) continue;
				const label = number.format(stop.label);
				if (dot.textContent !== label) dot.textContent = label;
				dot.hidden = !stop.to.visible;
				dot.style.left = `${stop.to.x}px`;
				dot.style.top = `${stop.to.y}px`;
			}
		},
	};
}
