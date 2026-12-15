// The map panel at work: it opens on the key or the button, paints the picture of the Broad for what the company has
// walked, and marks the company, its fire and the scale. The terrain is painted once per seed, when the map is first
// opened; the fog only when the walked area grows; a frame redraws only if something it shows has changed.

import type { MapPoint } from "../sim/point";
import {
	insidePlan,
	places,
	planMinX,
	planMinY,
	tileColumns,
	tileRows,
} from "../sim/world/world-plan";
import { exploredCount } from "../sim/world-explored";
import type { WorldKnowledge } from "../sim/world-explored-knowledge";
import type { PlainMessage, Translator } from "../ui/catalogs/format-message";
import { keyLabel } from "../ui/settings";
import { worldMapPanel } from "../ui/world-map-panel";
import { placeNames } from "./region-exploring";
import { computeField, type Field, planExtent } from "./world-field";
import { atSea, biomeLabels, seededBiome } from "./world-legend";
import {
	cameraCone,
	coneMetres,
	type MapCamera,
	watchCamera,
} from "./world-map-camera";
import { drawCameraCone } from "./world-map-camera-draw";
import {
	drawMapPicture,
	mapSide,
	parchment,
	worldMapImage,
} from "./world-map-image";
import {
	drawMapLabels,
	type MapLabel,
	mapLabels,
} from "./world-map-image-labels";
import {
	clampView,
	distanceParts,
	fitView,
	type MapView,
	panBy,
	scaleBar,
	toScreen,
	zoomAt,
	zoomStep,
} from "./world-map-view";

/** Where the company and its fire stand, in the plan frame, and which way the company faces (0 is north). */
export type MapWhere = {
	company?: MapPoint;
	heading: number;
	fire?: MapPoint;
	/** Where the camera stands and which way it looks, if it has a heading. */
	camera?: MapCamera;
};

/** The zoom a recentre settles on: about 15 km across the picture area. */
const recentreMetresPerPixel = 24;
const ink = "rgba(48,38,28,0.92)";

export function worldMapSession(deps: {
	translator: Translator;
	seed: number;
	knowledge: WorldKnowledge;
	where: () => MapWhere;
	/** The physical key that opens and closes the map, read live from the settings. */
	keyCode: () => string;
	/** Called when the map closes, to give the keyboard back to the game. */
	returnFocus: () => void;
	/** The key's label on the player's layout, for the HUD button. */
	keyLabelChanged: (label: string) => void;
	/** The field of the seed, if the session already has it; computed in slices on the first opening otherwise. */
	field?: Field;
	revealMap?: () => boolean;
	/** The named settlements to mark, given whether the whole map is revealed (no fog of war). */
	settlements?: (all: boolean) => { name: string; x: number; y: number }[];
}) {
	let translator = deps.translator;
	const panel = worldMapPanel({
		recentre: () => recentre(),
		zoom: (direction) => {
			zoomAt(
				view,
				direction === 1 ? zoomStep : 1 / zoomStep,
				{ x: viewport.width / 2, y: viewport.height / 2 },
				viewport,
			);
			dirty = true;
		},
		closed: () => {
			stage.classList.remove("is-dragging");
			dragging = undefined;
			deps.returnFocus();
		},
	});
	const { canvas, stage } = panel;
	const context = canvas.getContext("2d");
	const picture = document.createElement("canvas");
	picture.width = picture.height = mapSide;
	const pictureContext = picture.getContext("2d");
	const view: MapView = { x: 0, y: 0, metresPerPixel: 1 };
	const viewport = { width: 1, height: 1 };
	let ratio = 1;
	let fitted = false;
	let dirty = true;
	let dragging: { id: number; x: number; y: number } | undefined;
	let image: ReturnType<typeof worldMapImage> | undefined;
	let imageData: ImageData | undefined;
	let loading = false;
	let drawnTiles = -1;
	let labelsKey = -1;
	let campsDrawn = 0;
	let labels: MapLabel[] = [];
	let screenLabels: MapLabel[] = [];
	let infoKey = "";
	let label = "";
	let serif = "serif";
	const seen = { x: Number.NaN, y: Number.NaN, heading: Number.NaN };
	const seenFire = { x: Number.NaN, y: Number.NaN };
	const cameraWatch = watchCamera();

	const msg = (key: PlainMessage) => translator.formatMessage(key);

	function size() {
		ratio = Math.max(1, window.devicePixelRatio || 1);
		viewport.width = Math.max(1, stage.clientWidth);
		viewport.height = Math.max(1, stage.clientHeight);
		canvas.width = Math.round(viewport.width * ratio);
		canvas.height = Math.round(viewport.height * ratio);
		if (!fitted) {
			Object.assign(view, fitView(viewport));
			fitted = true;
		}
		clampView(view, viewport);
		dirty = true;
	}
	if (typeof ResizeObserver === "function")
		new ResizeObserver(() => {
			if (panel.isOpen) size();
		}).observe(stage);

	function recentre() {
		const at = deps.where().company;
		if (at) {
			view.x = at.x;
			view.y = at.y;
		}
		view.metresPerPixel = recentreMetresPerPixel;
		clampView(view, viewport);
		dirty = true;
	}

	/** The terrain of the seed, painted in slices so opening the map never stalls a frame. */
	async function paintTerrain() {
		if (image || loading) return;
		loading = true;
		const field =
			deps.field ??
			(await computeField(deps.seed, 4, {
				stop: () => false,
				progress: () => {},
				now: () => performance.now(),
				pause: () => new Promise((resolve) => setTimeout(resolve, 0)),
				budget: 8,
			}));
		loading = false;
		if (!field) return;
		await new Promise((resolve) => setTimeout(resolve, 0));
		image = worldMapImage(field, deps.seed);
		drawnTiles = -1;
		dirty = true;
	}

	function plot(at: MapPoint) {
		return toScreen(view, viewport, at.x, at.y);
	}

	function placesKey() {
		let key = 0;
		places.forEach((place, index) => {
			const state = deps.knowledge.places.get(place.id);
			key += (state === "visited" ? 2 : state === "heard" ? 1 : 0) * 3 ** index;
		});
		return key;
	}

	function describe(tiles: number, where: MapWhere) {
		const number = new Intl.NumberFormat(translator.locale, {
			maximumFractionDigits: 1,
		});
		const share = tiles / (tileColumns * tileRows);
		const percent = new Intl.NumberFormat(translator.locale, {
			style: "percent",
			// A company that has just arrived has walked a tile or two: "0 %" would read as nothing.
			maximumFractionDigits: share < 0.1 ? 1 : 0,
		}).format(share);
		const length = (metres: number) => {
			const { unit, value } = distanceParts(metres);
			return translator.formatMessage(
				unit === "km" ? "worldMapKm" : "worldMapMetres",
				{ value: number.format(value) },
			);
		};
		const at = where.company;
		let nearest: { id: string; state: string; metres: number } | undefined;
		if (at)
			for (const place of places) {
				const state = deps.knowledge.places.get(place.id);
				if (state !== "heard" && state !== "visited") continue;
				const metres = Math.hypot(place.x - at.x, place.y - at.y);
				if (!nearest || metres < nearest.metres)
					nearest = { id: place.id, state, metres };
			}
		panel.update({
			share,
			shareText: translator.formatMessage("worldMapExploredShare", {
				percent,
			}),
			here:
				at && insidePlan(at.x, at.y)
					? atSea(deps.seed, at.x, at.y)
						? msg("worldMapHereSea")
						: translator.formatMessage("worldMapHere", {
								biome: msg(biomeLabels[seededBiome(deps.seed, at.x, at.y)]),
							})
					: "",
			place: nearest
				? {
						name: msg(placeNames[nearest.id as keyof typeof placeNames]),
						detail: translator.formatMessage("worldMapDistance", {
							state: msg(
								nearest.state === "visited"
									? "worldMapVisited"
									: "worldMapHeard",
							),
							distance: length(nearest.metres),
						}),
					}
				: undefined,
		});
		return length;
	}

	function draw(where: MapWhere, length: (metres: number) => string) {
		if (!context) return;
		context.setTransform(ratio, 0, 0, ratio, 0, 0);
		context.fillStyle = `rgb(${parchment.join(",")})`;
		context.fillRect(0, 0, viewport.width, viewport.height);
		if (image && pictureContext) {
			const reveal = deps.revealMap?.() === true;
			const tiles = reveal ? -2 : exploredCount(deps.knowledge.explored);
			if (tiles !== drawnTiles) {
				const buffer = image.compose(deps.knowledge.explored, reveal);
				imageData ??= new ImageData(buffer, mapSide, mapSide);
				pictureContext.putImageData(imageData, 0, 0);
				drawnTiles = tiles;
			}
			const corner = toScreen(view, viewport, planMinX, planMinY + planExtent);
			const side = planExtent / view.metresPerPixel;
			context.imageSmoothingEnabled = true;
			context.imageSmoothingQuality = "high";
			drawMapPicture(context, picture, corner.x, corner.y, side);
			const camps = deps.settlements?.(reveal) ?? [];
			if (camps.length !== campsDrawn) {
				campsDrawn = camps.length;
				labelsKey = -1;
			}
			const key = drawnTiles * 100000 + placesKey();
			if (key !== labelsKey) {
				const { explored, places } = deps.knowledge;
				labels = mapLabels({ seed: deps.seed, explored, places, camps, msg });
				screenLabels = labels.map((each) => ({ ...each }));
				labelsKey = key;
			}
			labels.forEach((each, index) => {
				const at = screenLabels[index];
				if (!at) return;
				at.px = corner.x + (each.px / mapSide) * side;
				at.py = corner.y + (each.py / mapSide) * side;
			});
			drawMapLabels(
				context as unknown as Parameters<typeof drawMapLabels>[0],
				screenLabels,
				serif,
			);
			canvas.dataset.placeMarkers = JSON.stringify(
				screenLabels.filter((label) => label.kind === "place"),
			);
		}
		if (where.camera) cone(where.camera);
		if (where.fire) marker(where.fire);
		if (where.company) arrow(where.company, where.heading);
		else delete canvas.dataset.companyMarker;
		bar(length);
		// What a browser test reads: whether the terrain is painted, and where the view stands.
		canvas.dataset.terrain = image ? "ready" : "loading";
		// "x y yaw length", the length in map pixels.
		if (where.camera)
			canvas.dataset.cameraCone = `${Math.round(where.camera.x)} ${Math.round(where.camera.y)} ${Math.round(where.camera.yaw * 1000) / 1000} ${Math.round(coneMetres(where.camera, view.metresPerPixel) / view.metresPerPixel)}`;
		else delete canvas.dataset.cameraCone;
		stage.dataset.view = `${Math.round(view.x)} ${Math.round(view.y)} ${Math.round(view.metresPerPixel * 10) / 10}`;
	}

	function cone(camera: MapCamera) {
		if (!context) return;
		const [tip, edge, other] = cameraCone(
			camera,
			coneMetres(camera, view.metresPerPixel),
		);
		drawCameraCone(context, [plot(tip), plot(edge), plot(other)], ink);
	}

	function marker(at: MapPoint) {
		if (!context) return;
		const { x, y } = plot(at);
		context.beginPath();
		context.arc(x, y, 6, 0, Math.PI * 2);
		context.fillStyle = "#d8662c";
		context.fill();
		context.lineWidth = 2;
		context.strokeStyle = ink;
		context.stroke();
	}

	function arrow(at: MapPoint, heading: number) {
		if (!context) return;
		const { x, y } = plot(at);
		canvas.dataset.companyMarker = JSON.stringify({ x, y });
		const dx = Math.sin(heading);
		const dy = -Math.cos(heading);
		context.beginPath();
		context.arc(x, y, 15, 0, Math.PI * 2);
		context.fillStyle = "rgba(201,162,74,0.22)";
		context.fill();
		context.setLineDash([3, 3]);
		context.lineWidth = 1;
		context.strokeStyle = "rgba(48,38,28,0.55)";
		context.stroke();
		context.setLineDash([]);
		context.beginPath();
		context.moveTo(x + dx * 11, y + dy * 11);
		context.lineTo(x - dx * 7 - dy * 7, y - dy * 7 + dx * 7);
		context.lineTo(x - dx * 3, y - dy * 3);
		context.lineTo(x - dx * 7 + dy * 7, y - dy * 7 - dx * 7);
		context.closePath();
		context.fillStyle = "#c9a24a";
		context.fill();
		context.lineWidth = 1.6;
		context.strokeStyle = ink;
		context.lineJoin = "round";
		context.stroke();
	}

	function bar(length: (metres: number) => string) {
		if (!context) return;
		const { metres, pixels } = scaleBar(view.metresPerPixel);
		const left = 16;
		const base = viewport.height - 20;
		context.beginPath();
		context.moveTo(left, base - 5);
		context.lineTo(left, base);
		context.lineTo(left + pixels, base);
		context.lineTo(left + pixels, base - 5);
		context.lineWidth = 2;
		context.strokeStyle = ink;
		context.stroke();
		context.font = `600 13px ${serif}`;
		context.textAlign = "left";
		context.textBaseline = "bottom";
		context.lineWidth = 3;
		context.strokeStyle = "rgba(244,236,214,0.85)";
		context.fillStyle = ink;
		const text = length(metres);
		context.strokeText(text, left, base - 8);
		context.fillText(text, left, base - 8);
	}

	function changed(where: MapWhere) {
		const at = where.company;
		const fire = where.fire;
		const moved =
			(at?.x ?? Number.NaN) !== seen.x ||
			(at?.y ?? Number.NaN) !== seen.y ||
			where.heading !== seen.heading ||
			(fire?.x ?? Number.NaN) !== seenFire.x ||
			(fire?.y ?? Number.NaN) !== seenFire.y ||
			cameraWatch(where.camera);
		seen.x = at?.x ?? Number.NaN;
		seen.y = at?.y ?? Number.NaN;
		seen.heading = where.heading;
		seenFire.x = fire?.x ?? Number.NaN;
		seenFire.y = fire?.y ?? Number.NaN;
		return moved;
	}

	let lastLength: (metres: number) => string = () => "";
	function frame() {
		if (!panel.isOpen) return;
		const where = deps.where();
		const tiles = exploredCount(deps.knowledge.explored);
		const key = `${tiles}:${placesKey()}:${Math.round((where.company?.x ?? 0) / 40)}:${Math.round((where.company?.y ?? 0) / 40)}`;
		if (key !== infoKey) {
			lastLength = describe(tiles, where);
			infoKey = key;
		}
		if (changed(where) || dirty) {
			draw(where, lastLength);
			dirty = false;
		}
	}

	stage.addEventListener("pointerdown", (event) => {
		// The zoom buttons sit on the picture: pressing one must not start a drag, which would capture its click.
		if (event.button !== 0 || (event.target as Element).closest("button"))
			return;
		dragging = { id: event.pointerId, x: event.clientX, y: event.clientY };
		stage.setPointerCapture(event.pointerId);
		stage.classList.add("is-dragging");
	});
	stage.addEventListener("pointermove", (event) => {
		if (!dragging || dragging.id !== event.pointerId) return;
		panBy(
			view,
			event.clientX - dragging.x,
			event.clientY - dragging.y,
			viewport,
		);
		dragging.x = event.clientX;
		dragging.y = event.clientY;
		dirty = true;
	});
	const drop = (event: PointerEvent) => {
		if (dragging?.id !== event.pointerId) return;
		dragging = undefined;
		stage.classList.remove("is-dragging");
	};
	stage.addEventListener("pointerup", drop);
	stage.addEventListener("pointercancel", drop);
	stage.addEventListener(
		"wheel",
		(event) => {
			event.preventDefault();
			const box = stage.getBoundingClientRect();
			zoomAt(
				view,
				event.deltaY < 0 ? zoomStep : 1 / zoomStep,
				{ x: event.clientX - box.left, y: event.clientY - box.top },
				viewport,
			);
			dirty = true;
		},
		{ passive: false },
	);
	panel.dialog.addEventListener("keydown", (event) => {
		if (event.code !== deps.keyCode() || event.repeat) return;
		event.preventDefault();
		panel.close();
	});

	function translate(next: Translator) {
		translator = next;
		panel.translate(next, label || keyFallback());
		labelsKey = -1;
		infoKey = "";
		dirty = true;
		void keyLabel(deps.keyCode()).then((value) => {
			if (value === label) return;
			label = value;
			deps.keyLabelChanged(value);
			panel.translate(translator, value);
			infoKey = "";
		});
	}
	const keyFallback = () => deps.keyCode().replace(/^(Key|Digit)/, "");

	function open() {
		if (panel.isOpen) return;
		serif =
			getComputedStyle(document.body)
				.getPropertyValue("--font-display")
				.trim() || "serif";
		panel.open();
		size();
		if (!image) recentre();
		infoKey = "";
		void paintTerrain();
		frame();
	}

	translate(deps.translator);
	return {
		translate,
		open,
		close: () => panel.close(),
		toggle: () => (panel.isOpen ? panel.close() : open()),
		frame,
		get isOpen() {
			return panel.isOpen;
		},
	};
}
