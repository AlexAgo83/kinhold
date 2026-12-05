import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element, icon } from "./dom";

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

export type PerformanceSample = {
	frames: number[];
	frame: number;
	terrain: number;
	characters: number;
	grass: number;
	shadows: number;
};

export function performancePanel({ locale, formatMessage }: Translator) {
	const root = hudPanel("kf-hud-performance", "top");
	root.hidden = true;
	const { header, meta } = heading(formatMessage("hudPerformance"), "");
	const graph = element("canvas", "kf-hud-graph");
	graph.width = 300;
	graph.height = 48;
	graph.setAttribute("aria-label", formatMessage("hudFrameGraph"));
	const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	const formatMs = (value: number) =>
		formatMessage("hudMilliseconds", {
			value: number.format(Math.max(0, value)),
		});
	const rows = (
		[
			["terrain", "hudTerrain"],
			["characters", "hudCharacters"],
			["grass", "hudGrass"],
			["shadows", "hudShadows"],
		] as const
	).map(([system, key], index) => {
		const row = element("div", "kf-hud-cost");
		row.style.setProperty("--row-delay", `${index * 60}ms`);
		const value = element("span");
		const bar = element("meter");
		bar.setAttribute("aria-label", formatMessage(key));
		row.append(element("span", "", formatMessage(key)), bar, value);
		return { system, row, bar, value };
	});
	root.append(header, graph, ...rows.map(({ row }) => row));
	const context = graph.getContext("2d");
	return {
		root,
		update(wanted: boolean, sample?: PerformanceSample) {
			root.hidden = !wanted;
			if (!wanted || !sample) return;
			meta.textContent = formatMessage("hudFrameSummary", {
				fps: number.format(1000 / sample.frame),
				time: formatMs(sample.frame),
			});
			const total = rows.reduce((sum, { system }) => sum + sample[system], 0);
			for (const { system, bar, value } of rows) {
				bar.max = Math.max(1, total);
				bar.value = sample[system];
				value.textContent = formatMs(sample[system]);
			}
			if (!context) return;
			const style = getComputedStyle(root);
			const limit = Math.max(33.4, ...sample.frames);
			const y = (ms: number) =>
				graph.height - 2 - (ms / limit) * (graph.height - 4);
			context.clearRect(0, 0, graph.width, graph.height);
			context.strokeStyle = style.getPropertyValue("--ink-muted").trim();
			context.setLineDash([3, 3]);
			context.beginPath();
			context.moveTo(0, y(16.7));
			context.lineTo(graph.width, y(16.7));
			context.stroke();
			const step = graph.width / 119;
			const offset = 120 - sample.frames.length;
			context.setLineDash([]);
			context.strokeStyle = style.getPropertyValue("--ink").trim();
			context.beginPath();
			sample.frames.forEach((ms, index) => {
				const x = (offset + index) * step;
				if (index === 0) context.moveTo(x, y(ms));
				else context.lineTo(x, y(ms));
			});
			context.stroke();
		},
	};
}

export type JournalEntry = {
	hour: number;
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
	const lines = icon(1);
	lines.removeAttribute("viewBox");
	root.append(lines);
	const dots: HTMLSpanElement[] = [];
	return {
		root,
		update(points: readonly Point[]) {
			const count = Math.max(0, points.length - 1);
			while (dots.length > count) dots.pop()?.remove();
			for (let index = dots.length; index < count; index++) {
				const dot = element(
					"span",
					"kf-hud-waypoint",
					number.format(index + 1),
				);
				root.append(dot);
				dots.push(dot);
			}
			const segments: SVGLineElement[] = [];
			for (const [index, dot] of dots.entries()) {
				const from = points[index];
				const to = points[index + 1];
				if (!from || !to) continue;
				dot.hidden = !to.visible;
				dot.style.left = `${to.x}px`;
				dot.style.top = `${to.y}px`;
				if (!from.visible || !to.visible) continue;
				const line = document.createElementNS(
					"http://www.w3.org/2000/svg",
					"line",
				);
				line.setAttribute("x1", String(from.x));
				line.setAttribute("y1", String(from.y));
				line.setAttribute("x2", String(to.x));
				line.setAttribute("y2", String(to.y));
				segments.push(line);
			}
			lines.replaceChildren(...segments);
		},
	};
}
