import "./world-view.css";
import { planMinX, planMinY } from "../sim/world/world-plan";
import type { PlainMessage, Translator } from "../ui/catalogs/format-message";
import { element } from "../ui/dom";
import { settingButton } from "../ui/settings-stepper";
import { studioSegments } from "../ui/studio-controls";
import { readSave } from "./ford-save";
import {
	dominantBiome,
	type Field,
	fieldStore,
	metresAt,
	planExtent,
} from "./world-field";
import { drawFrame, rectOf } from "./world-frame";
import { historyLayer } from "./world-history-layer";
import { biomeLabels, biomeLegend } from "./world-legend";
import {
	broad,
	canvasSize,
	clamp,
	clampView,
	isStart,
	isTileLayer,
	type Layer,
	regionName,
	startTiles,
	tileIndex,
	tileSize,
	toMetres,
	toPixels,
	wholeBroad,
	zoomAt,
} from "./world-map";
import { tileReading } from "./world-reading";
import { defaultWorldSeed } from "./world-seed";
import { paintTiles } from "./world-tile-paint";
import { tileStore, workerCompute } from "./world-tile-store";
import { seamsOf, windowTiles } from "./world-tiles";

type Message = PlainMessage;

/** The Studio's World tab: the whole Broad from above, to explore it and debug the generated world. */
export function worldView(
	translator: Translator,
	theme: () => "parchment" | "dusk",
) {
	const msg = (key: Message) => translator.formatMessage(key);
	const number = new Intl.NumberFormat(translator.locale, {
		maximumFractionDigits: 1,
	});
	const root = element("section", "kf-world");
	let view = wholeBroad();
	let layer: Layer = "height";
	// The world seed of the latest save, so the tab shows the world that game generates; without a save, the default.
	let seed = readSave()?.worldSeed ?? defaultWorldSeed;
	let seedB = seed === 2 ? 3 : 2;
	let compare = false;
	let grid = true;
	let startArea = true;
	let selected: { tx: number; ty: number } | undefined;
	let state: "idle" | "loading" | "ready" | "failed" = "idle";

	const canvas = element("canvas", "kf-world__canvas kf-paper");
	canvas.width = canvasSize;
	canvas.height = canvasSize;
	canvas.setAttribute("role", "img");
	canvas.setAttribute("aria-label", msg("worldCanvas"));
	canvas.tabIndex = 0;

	const row = (label: string, value = "") => {
		const line = element("div", "kf-world__row");
		const output = element("output", "", value);
		line.append(element("span", "", label), output);
		return { line, output };
	};
	const rows = {
		cursor: row(msg("worldCursor")),
		tile: row(msg("worldTile")),
		region: row(msg("worldRegion")),
		range: row(msg("worldRange")),
		start: row(msg("worldStartState")),
		biome: row(msg("worldBiomeAt")),
		height: row(msg("worldHeightAt")),
		heightSum: row(msg("worldChecksumHeights")),
		groundSum: row(msg("worldChecksumGround")),
		seams: row(msg("worldSeamsDiffer")),
		reliefRange: row(msg("worldReliefRange")),
	};
	const status = element("p", "kf-world__note");

	const history = historyLayer(translator, () => draw());
	const layers = studioSegments<Layer>(
		translator,
		"worldLayers",
		[
			["height", msg("worldLayerHeight")],
			["biomes", msg("worldLayerBiomes")],
			["checksum", msg("worldLayerChecksum")],
			["seams", msg("worldLayerSeams")],
			["relief", msg("worldLayerRelief")],
			["history", msg("worldLayerHistory")],
		],
		layer,
		(value) => {
			layer = value;
			history.setActive(value === "history");
			askTiles();
			draw();
		},
	);
	const seedField = (
		label: Message,
		value: number,
		change: (seed: number) => void,
	) => {
		const input = element("input");
		input.type = "number";
		input.min = "0";
		input.max = "4294967295";
		input.value = String(value);
		input.setAttribute("aria-label", msg(label));
		input.addEventListener("change", () => {
			const next = clamp(Math.round(Number(input.value)) || 0, 0, 4294967295);
			input.value = String(next);
			change(next);
			ensure();
			draw();
		});
		return input;
	};
	const seedInput = seedField("worldSeed", seed, (next) => {
		seed = next;
		askTiles();
	});
	const seedInputB = seedField("worldSeedB", seedB, (next) => {
		seedB = next;
	});
	const toggle = (
		label: Message,
		on: boolean,
		change: (on: boolean) => void,
	) => {
		let value = on;
		const button = settingButton(msg(label), () => {
			value = !value;
			button.setAttribute("aria-pressed", String(value));
			change(value);
			draw();
		});
		button.setAttribute("aria-pressed", String(value));
		return button;
	};
	const move = (factor: number) => {
		view = zoomAt(view, canvasSize / 2, canvasSize / 2, factor);
		draw();
	};

	const controls = element("div", "kf-world__scroll");
	const controlsPanel = element("aside", "kf-world__controls kf-paper");
	controlsPanel.append(controls);
	controls.append(
		element("h3", "", msg("worldTab")),
		row(msg("worldLayers")).line,
		layers.root,
		history.root,
		biomeLegend(msg),
		row(msg("worldSeed")).line,
		seedInput,
		toggle("worldCompare", compare, (on) => {
			compare = on;
			ensure();
		}),
		row(msg("worldSeedB")).line,
		seedInputB,
		toggle("worldGrid", grid, (on) => {
			grid = on;
		}),
		toggle("worldStart", startArea, (on) => {
			startArea = on;
		}),
		settingButton(msg("worldZoomIn"), () => move(1.6)),
		settingButton(msg("worldZoomOut"), () => move(1 / 1.6)),
		settingButton(msg("worldFit"), () => {
			view = wholeBroad();
			draw();
		}),
		status,
	);
	const reading = element("div", "kf-world__scroll");
	const readingPanel = element("aside", "kf-world__reading kf-paper");
	readingPanel.append(reading);
	reading.append(
		element("h3", "", msg("worldReading")),
		...Object.values(rows).map(({ line }) => line),
	);
	root.append(controlsPanel, canvas, readingPanel);

	const store = fieldStore(
		() => (compare ? [seed, seedB] : [seed]),
		() => draw(),
	);
	const { fields, running } = store;
	const ensure = store.ensure;
	// The Checksum and Seams layers: the tiles of a bounded window, generated in a worker.
	const tiles = tileStore(workerCompute(), () => draw());
	function windowCentre() {
		return selected ?? { tx: tileIndex(view.x), ty: tileIndex(view.y) };
	}
	function askTiles() {
		if (isTileLayer(layer)) tiles.request(seed, windowCentre());
	}

	function surfaceFor(field: Field) {
		return store.surfaceFor(
			field,
			layer === "biomes" ? "biomes" : "height",
			theme() === "dusk",
		);
	}

	function paint(
		context: CanvasRenderingContext2D,
		key: number,
		clip?: readonly [number, number],
	) {
		const field = fields.get(key);
		const surface = field && surfaceFor(field);
		if (!field || !surface) return;
		const half = field.cell / 2;
		const top = toPixels(view, planMinX - half, planMinY + planExtent + half);
		const side = (planExtent + field.cell) * view.scale;
		context.save();
		if (clip) {
			context.beginPath();
			context.rect(clip[0], 0, clip[1] - clip[0], canvasSize);
			context.clip();
		}
		context.imageSmoothingEnabled = true;
		context.drawImage(surface, top.px, top.py, side, side);
		context.restore();
	}

	/** The height in metres at a point, from the field of `key`. */
	function heightAt(key: number, x: number, y: number) {
		const field = fields.get(key);
		return field && metresAt(field, x, y);
	}

	function draw() {
		const context = canvas.getContext("2d");
		if (!context) return;
		const dusk = theme() === "dusk";
		const ink = dusk ? "#e6dcc4" : "#3a2f20";
		context.fillStyle = dusk ? "#151a26" : "#e9dfc6";
		context.fillRect(0, 0, canvasSize, canvasSize);
		if (compare) {
			paint(context, seed, [0, canvasSize / 2]);
			paint(context, seedB, [canvasSize / 2, canvasSize]);
		} else paint(context, seed);
		const rect = (x0: number, y0: number, x1: number, y1: number) =>
			rectOf(view, x0, y0, x1, y1);
		if (isTileLayer(layer)) {
			const computed = tiles.progress();
			paintTiles(
				context,
				view,
				layer,
				dusk,
				{
					...computed,
					infos: tiles.infos,
					seams: seamsOf(tiles.infos, computed.seed, computed.tiles),
				},
				windowTiles(windowCentre()),
			);
		}
		if (layer === "history") history.paint(context, view, seed, dusk);
		drawFrame(context, view, dusk, grid);
		if (compare) {
			context.strokeStyle = ink;
			context.lineWidth = 2;
			context.beginPath();
			context.moveTo(canvasSize / 2, 0);
			context.lineTo(canvasSize / 2, canvasSize);
			context.stroke();
			context.fillStyle = ink;
			context.font = "bold 22px sans-serif";
			context.fillText(`A ${seed}`, 12, canvasSize - 14);
			context.fillText(`B ${seedB}`, canvasSize / 2 + 12, canvasSize - 14);
		}
		if (startArea) {
			context.strokeStyle = dusk ? "#f0c060" : "#9a3a1a";
			context.lineWidth = 2.5;
			context.setLineDash([10, 6]);
			const low = startTiles.min * tileSize;
			const high = (startTiles.max + 1) * tileSize;
			context.strokeRect(...rect(low, low, high, high));
			context.setLineDash([]);
		}
		if (selected) {
			context.strokeStyle = dusk ? "#7fd0ff" : "#0a4a8a";
			context.lineWidth = 3;
			const x0 = selected.tx * tileSize;
			const y0 = selected.ty * tileSize;
			context.strokeRect(...rect(x0, y0, x0 + tileSize, y0 + tileSize));
		}
		canvas.dataset.worldScale = view.scale.toFixed(5);
		canvas.dataset.worldState = state;
		canvas.dataset.worldTile = selected ? `${selected.tx},${selected.ty}` : "";
		canvas.dataset.worldLayer = layer;
		canvas.dataset.worldHistory = history.isActive() ? history.dataset() : "";
		const own = fields.get(seed);
		canvas.dataset.worldField = own
			? own.stride === 1
				? "full"
				: "preview"
			: "none";
		canvas.dataset.worldCompare = String(compare);
		const { done, total } = tiles.progress();
		canvas.dataset.worldTiles = `${done}/${total}`;
		canvas.dataset.worldSeams = String(
			seamsOf(tiles.infos, seed, windowTiles(windowCentre())).filter(
				({ state }) => state === "differs",
			).length,
		);
		const progress = Math.min(...[...running.values(), 1]);
		status.textContent =
			running.size > 0
				? `${msg("worldComputing")} ${Math.round(progress * 100)} %`
				: state === "loading"
					? msg("worldLoading")
					: state === "failed"
						? msg("worldFailed")
						: isTileLayer(layer)
							? tileNote()
							: msg("worldSeedNote");
		readTile();
	}

	function tileNote() {
		const { done, total, failed } = tiles.progress();
		return failed
			? msg("worldTilesFailed")
			: `${msg("worldTileWindow")} ${done} / ${total}`;
	}

	function pick(px: number, py: number) {
		const { x, y } = toMetres(view, px, py);
		if (x < broad.minX || x >= broad.maxX || y < broad.minY || y >= broad.maxY)
			return undefined;
		return { x, y, tx: tileIndex(x), ty: tileIndex(y) };
	}
	function read(point: ReturnType<typeof pick>) {
		if (!point) {
			rows.cursor.output.textContent = "";
			return;
		}
		rows.cursor.output.textContent = `${Math.round(point.x)}, ${Math.round(point.y)} m`;
	}
	function readTile() {
		if (!selected) {
			rows.tile.output.textContent = msg("worldNoTile");
			for (const [key, { output }] of Object.entries(rows))
				if (key !== "cursor" && key !== "tile") output.textContent = "";
			return;
		}
		const x0 = selected.tx * tileSize;
		const y0 = selected.ty * tileSize;
		rows.tile.output.textContent = `${selected.tx}, ${selected.ty}`;
		rows.region.output.textContent =
			regionName(x0 + tileSize / 2, y0 + tileSize / 2) ?? "";
		rows.range.output.textContent = `x ${x0} → ${x0 + tileSize}, y ${y0} → ${y0 + tileSize}`;
		rows.start.output.textContent = msg(
			isStart(selected.tx, selected.ty) ? "worldStartYes" : "worldStartNo",
		);
		const field = fields.get(seed);
		const biome =
			field && dominantBiome(field, x0 + tileSize / 2, y0 + tileSize / 2);
		rows.biome.output.textContent = biome ? msg(biomeLabels[biome]) : "";
		const height = heightAt(seed, x0 + tileSize / 2, y0 + tileSize / 2);
		rows.height.output.textContent =
			height === undefined ? "" : `${number.format(height)} m`;
		const reading = tileReading(
			tiles.infos,
			seed,
			selected,
			tiles.progress().tiles,
			layer,
			number.format,
		);
		rows.heightSum.output.textContent = reading.heights;
		rows.groundSum.output.textContent = reading.ground;
		rows.reliefRange.output.textContent = reading.range;
		rows.seams.output.textContent = reading.seams;
	}

	const scaled = (event: PointerEvent | WheelEvent) => {
		const box = canvas.getBoundingClientRect();
		return {
			px: ((event.clientX - box.left) * canvasSize) / box.width,
			py: ((event.clientY - box.top) * canvasSize) / box.height,
			ratio: canvasSize / box.width,
		};
	};
	let drag: { x: number; y: number; moved: number } | undefined;
	canvas.addEventListener(
		"wheel",
		(event) => {
			event.preventDefault();
			const { px, py } = scaled(event);
			view = zoomAt(view, px, py, Math.exp(-event.deltaY * 0.0015));
			draw();
		},
		{ passive: false },
	);
	canvas.addEventListener("pointerdown", (event) => {
		canvas.setPointerCapture(event.pointerId);
		drag = { x: event.clientX, y: event.clientY, moved: 0 };
	});
	canvas.addEventListener("pointermove", (event) => {
		const { px, py, ratio } = scaled(event);
		if (drag) {
			const dx = event.clientX - drag.x;
			const dy = event.clientY - drag.y;
			drag.moved += Math.abs(dx) + Math.abs(dy);
			drag.x = event.clientX;
			drag.y = event.clientY;
			view = clampView({
				...view,
				x: view.x - (dx * ratio) / view.scale,
				y: view.y + (dy * ratio) / view.scale,
			});
			draw();
		}
		const over = pick(px, py);
		read(over);
		if (over && history.isActive()) history.read(over.x, over.y);
	});
	canvas.addEventListener("pointerup", (event) => {
		const click = drag && drag.moved < 5;
		drag = undefined;
		if (!click) return;
		const point = pick(scaled(event).px, scaled(event).py);
		selected = point ? { tx: point.tx, ty: point.ty } : undefined;
		if (point && history.isActive()) history.choose(point.x, point.y);
		askTiles();
		readTile();
		draw();
	});

	async function load() {
		if (state !== "idle") return;
		state = "loading";
		draw();
		try {
			store.clearSurfaces();
			state = "ready";
		} catch {
			state = "failed";
		}
		readTile();
		draw();
	}
	readTile();
	draw();
	return {
		root,
		redraw() {
			void load();
			ensure();
			draw();
		},
	};
}
