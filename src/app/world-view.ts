import "./world-view.css";
import {
	fetchRegionAsset,
	loadRegion,
	type Region,
} from "../render/region-terrain";
import type { PlainMessage, Translator } from "../ui/catalogs/format-message";
import { element } from "../ui/dom";
import { settingButton } from "../ui/settings-stepper";
import { studioSegments } from "../ui/studio-controls";
import {
	bakedTiles,
	broad,
	canvasSize,
	clamp,
	clampView,
	isBaked,
	type Layer,
	regionName,
	regionSize,
	relief,
	tileIndex,
	tileSize,
	toMetres,
	toPixels,
	wholeBroad,
	zoomAt,
} from "./world-map";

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
	let seed = 7;
	let grid = true;
	let bakedArea = true;
	let selected: { tx: number; ty: number } | undefined;
	let region: Region | undefined;
	let heights: Uint16Array | undefined;
	let image: HTMLCanvasElement | undefined;
	let imageTheme: "parchment" | "dusk" | undefined;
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
		baked: row(msg("worldBakedState")),
		height: row(msg("worldHeightAt")),
	};
	const status = element("p", "kf-world__note");

	const layers = studioSegments<Layer>(
		translator,
		"worldLayers",
		[
			["height", msg("worldLayerHeight")],
			["biomes", msg("worldLayerBiomes")],
			["checksum", msg("worldLayerChecksum")],
			["seams", msg("worldLayerSeams")],
		],
		layer,
		(value) => {
			layer = value;
			draw();
		},
	);
	const seedInput = element("input");
	seedInput.type = "number";
	seedInput.min = "0";
	seedInput.max = "4294967295";
	seedInput.value = String(seed);
	seedInput.setAttribute("aria-label", msg("worldSeed"));
	seedInput.addEventListener("change", () => {
		seed = clamp(Math.round(Number(seedInput.value)) || 0, 0, 4294967295);
		seedInput.value = String(seed);
		draw();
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

	const controls = element("aside", "kf-world__controls kf-paper");
	controls.append(
		element("h3", "", msg("worldTab")),
		row(msg("worldLayers")).line,
		layers.root,
		row(msg("worldSeed")).line,
		seedInput,
		toggle("worldGrid", grid, (on) => {
			grid = on;
		}),
		toggle("worldBaked", bakedArea, (on) => {
			bakedArea = on;
		}),
		settingButton(msg("worldZoomIn"), () => move(1.6)),
		settingButton(msg("worldZoomOut"), () => move(1 / 1.6)),
		settingButton(msg("worldFit"), () => {
			view = wholeBroad();
			draw();
		}),
		status,
	);
	const reading = element("aside", "kf-world__reading kf-paper");
	reading.append(
		element("h3", "", msg("worldReading")),
		...Object.values(rows).map(({ line }) => line),
	);
	root.append(controls, canvas, reading);

	function heightAt(x: number, y: number) {
		if (!region || !heights) return undefined;
		const { world } = region;
		const count = world.cells + 1;
		const column = Math.round((x - world.origin) / world.cell);
		const line = Math.round((y - world.origin) / world.cell);
		if (column < 0 || line < 0 || column >= count || line >= count)
			return undefined;
		return region.decodeHeight(heights[line * count + column] ?? 0);
	}

	function bakedImage() {
		if (!region || !heights) return undefined;
		const dusk = theme() === "dusk";
		if (image && imageTheme === theme()) return image;
		const { world } = region;
		const count = world.cells + 1;
		const surface = document.createElement("canvas");
		surface.width = count;
		surface.height = count;
		const context = surface.getContext("2d");
		if (!context) return undefined;
		const pixels = relief(
			heights,
			count,
			region.max - region.min,
			world.cell,
			dusk,
		);
		context.putImageData(new ImageData(pixels, count, count), 0, 0);
		image = surface;
		imageTheme = theme();
		return surface;
	}

	function draw() {
		const context = canvas.getContext("2d");
		if (!context) return;
		const dusk = theme() === "dusk";
		const ink = dusk ? "#e6dcc4" : "#3a2f20";
		context.fillStyle = dusk ? "#151a26" : "#e9dfc6";
		context.fillRect(0, 0, canvasSize, canvasSize);
		const surface = bakedImage();
		if (surface && region) {
			const { world } = region;
			const top = toPixels(
				view,
				world.origin,
				world.origin + world.cells * world.cell,
			);
			const side = world.cells * world.cell * view.scale;
			context.imageSmoothingEnabled = true;
			context.drawImage(surface, top.px, top.py, side, side);
		}
		const rect = (x0: number, y0: number, x1: number, y1: number) => {
			const a = toPixels(view, x0, y1);
			const b = toPixels(view, x1, y0);
			return [a.px, a.py, b.px - a.px, b.py - a.py] as const;
		};
		if (grid) {
			context.strokeStyle = dusk
				? "rgba(230,220,196,0.22)"
				: "rgba(58,47,32,0.25)";
			context.lineWidth = 1;
			context.beginPath();
			for (let x = broad.minX; x <= broad.maxX; x += tileSize) {
				const a = toPixels(view, x, broad.minY);
				const b = toPixels(view, x, broad.maxY);
				context.moveTo(a.px, a.py);
				context.lineTo(b.px, b.py);
			}
			for (let y = broad.minY; y <= broad.maxY; y += tileSize) {
				const a = toPixels(view, broad.minX, y);
				const b = toPixels(view, broad.maxX, y);
				context.moveTo(a.px, a.py);
				context.lineTo(b.px, b.py);
			}
			context.stroke();
		}
		// The regions of the generation note, always drawn: they are the planning frame.
		context.strokeStyle = dusk ? "rgba(230,220,196,0.6)" : "rgba(58,47,32,0.6)";
		context.lineWidth = 1.5;
		context.fillStyle = ink;
		context.font = "20px sans-serif";
		for (let column = 0; column < 4; column += 1)
			for (let line = 0; line < 4; line += 1) {
				const x0 = broad.minX + column * regionSize;
				const y1 = broad.maxY - line * regionSize;
				context.strokeRect(...rect(x0, y1 - regionSize, x0 + regionSize, y1));
				if (view.scale < 0.2) {
					const corner = toPixels(view, x0, y1);
					context.fillText(
						`${"ABCD"[column]}${line + 1}`,
						corner.px + 8,
						corner.py + 24,
					);
				}
			}
		if (bakedArea) {
			context.strokeStyle = dusk ? "#f0c060" : "#9a3a1a";
			context.lineWidth = 2.5;
			context.setLineDash([10, 6]);
			const low = bakedTiles.min * tileSize;
			const high = (bakedTiles.max + 1) * tileSize;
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
		canvas.dataset.worldScale = number.format(view.scale);
		canvas.dataset.worldState = state;
		canvas.dataset.worldTile = selected ? `${selected.tx},${selected.ty}` : "";
		canvas.dataset.worldLayer = layer;
		status.textContent =
			state === "loading"
				? msg("worldLoading")
				: state === "failed"
					? msg("worldFailed")
					: layer === "height"
						? msg("worldSeedNote")
						: msg("worldNoGenerator");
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
			for (const key of ["region", "range", "baked", "height"] as const)
				rows[key].output.textContent = "";
			return;
		}
		const x0 = selected.tx * tileSize;
		const y0 = selected.ty * tileSize;
		rows.tile.output.textContent = `${selected.tx}, ${selected.ty}`;
		rows.region.output.textContent =
			regionName(x0 + tileSize / 2, y0 + tileSize / 2) ?? "";
		rows.range.output.textContent = `x ${x0} to ${x0 + tileSize}, y ${y0} to ${y0 + tileSize}`;
		rows.baked.output.textContent = msg(
			isBaked(selected.tx, selected.ty) ? "worldBakedYes" : "worldBakedNo",
		);
		const height = heightAt(x0 + tileSize / 2, y0 + tileSize / 2);
		rows.height.output.textContent =
			height === undefined ? "" : `${number.format(height)} m`;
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
		read(pick(px, py));
	});
	canvas.addEventListener("pointerup", (event) => {
		const click = drag && drag.moved < 5;
		drag = undefined;
		if (!click) return;
		const point = pick(scaled(event).px, scaled(event).py);
		selected = point ? { tx: point.tx, ty: point.ty } : undefined;
		readTile();
		draw();
	});

	async function load() {
		if (state !== "idle") return;
		state = "loading";
		draw();
		try {
			region = await loadRegion();
			heights = new Uint16Array(
				await (await fetchRegionAsset(region.world.height)).arrayBuffer(),
			);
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
			draw();
		},
	};
}
