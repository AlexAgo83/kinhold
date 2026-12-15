// The words and marks of the world map: biome names in spaced capitals, places by what the company knows of them.

import { followBiome } from "../sim/world/follow-biome";
import { placesOf } from "../sim/world/seed-places";
import {
	type BiomeId,
	biomeIds,
	planMinX,
	planMinY,
} from "../sim/world/world-plan";
import { type Explored, isExplored } from "../sim/world-explored";
import type { PlaceStates } from "../sim/world-places";
import type { PlainMessage } from "../ui/catalogs/format-message";
import { placeNames } from "./region-exploring";
import { biomeLabels } from "./world-legend";
import {
	type MapWindow,
	mapSide,
	toMapPixel,
	wholeBroad,
} from "./world-map-image";
import { fitBiomeLabels, placeBox } from "./world-map-label-fit";

/** The side of one tile of the exploration mask. */
const tileSize = 1024;

/**
 * Where each biome writes its name in the fixed plan: a point well inside it (Thistlewake is the ground between). The
 * map writes it where the seed's layout puts that point (M-2246).
 */
const biomeAnchors: Record<BiomeId, readonly [number, number]> = {
	lanternfell: [9000, 13200],
	saltmeadow: [18200, -2200],
	"ochre-steps": [2000, -12800],
	thistlewake: [3000, -2200],
};

export type MapLabel = {
	kind: "biome" | "place";
	text: string;
	/** Pixels from the top left corner of the picture. */
	px: number;
	py: number;
	/** A biome name: whether its ground has been walked. A place: whether it was visited or only heard of. */
	state: "walked" | "far" | "visited" | "heard";
};

type Layout = {
	/** The world's seed: the biome names and the places stand where its layout puts them. */
	seed: number;
	explored: Explored;
	places: PlaceStates;
	/** The settlements the history named that the map shows: visited places, by a name of their own. */
	camps?: readonly { name: string; x: number; y: number }[];
	msg: (key: PlainMessage) => string;
	side?: number;
	window?: MapWindow;
};

/**
 * The labels of the map: the four biome names, always there (the company knows them from the start) but fainter until
 * the ground has been walked, and the places it has heard of or visited. A place it knows nothing of gets none.
 */
export function mapLabels({
	seed,
	explored,
	places: states,
	camps = [],
	msg,
	side = mapSide,
	window = wholeBroad,
}: Layout): MapLabel[] {
	const anchor = (x: number, y: number) => {
		const { px, py } = toMapPixel(x, y, side, window);
		return { px, py };
	};
	const labels: MapLabel[] = [];
	const marks: MapLabel[] = [];
	for (const id of biomeIds) {
		const [x, y] = followBiome(seed, ...biomeAnchors[id]);
		const column = Math.floor((x - planMinX) / tileSize);
		const row = Math.floor((y - planMinY) / tileSize);
		labels.push({
			kind: "biome",
			text: msg(biomeLabels[id]).toLocaleUpperCase(),
			...anchor(x, y),
			state: isExplored(explored, column, row) ? "walked" : "far",
		});
	}
	for (const place of placesOf(seed)) {
		const state = states.get(place.id);
		if (state !== "heard" && state !== "visited") continue;
		marks.push({
			kind: "place",
			text: msg(placeNames[place.id as keyof typeof placeNames]),
			...anchor(place.x, place.y),
			state,
		});
	}
	for (const camp of camps)
		marks.push({
			kind: "place",
			text: camp.name,
			...anchor(camp.x, camp.y),
			state: "visited",
		});
	if (window === wholeBroad) {
		// Thistlewake is the ground between, so it gives way to the others.
		const biomes = labels.filter((label) => label.kind === "biome");
		const order = biomes
			.map((label, at) => ({ label, at }))
			.sort(
				(a, b) =>
					Number(biomeIds[a.at] === "thistlewake") -
						Number(biomeIds[b.at] === "thistlewake") || a.at - b.at,
			);
		const fitted = fitBiomeLabels(
			order.map((entry) => entry.label),
			side,
			undefined,
			marks.map(placeBox),
		);
		order.forEach((entry, at) => {
			const spot = fitted[at];
			if (!spot) return;
			entry.label.px = spot.px;
			entry.label.py = spot.py;
		});
	}
	return [...labels, ...marks];
}

/** The slice of a canvas 2D context the labels need, so tests and the capture tool can pass their own. */
export type LabelContext = {
	save: () => void;
	restore: () => void;
	beginPath: () => void;
	arc: (x: number, y: number, radius: number, from: number, to: number) => void;
	fill: () => void;
	stroke: () => void;
	fillText: (text: string, x: number, y: number) => void;
	strokeText: (text: string, x: number, y: number) => void;
	measureText: (text: string) => { width: number };
	setLineDash: (segments: number[]) => void;
	font: string;
	fillStyle: string;
	strokeStyle: string;
	lineWidth: number;
	textAlign: string;
	textBaseline: string;
	lineJoin: string;
	globalAlpha: number;
};

/**
 * Draws the labels. It uses nothing but its arguments, so the capture tool can ship its source to a browser page.
 * `scale` is the picture's pixels to a layout pixel, 1 at the whole-Broad size.
 */
export function drawMapLabels(
	context: LabelContext,
	labels: readonly MapLabel[],
	serif: string,
	scale = 1,
) {
	context.save();
	context.textBaseline = "middle";
	context.lineJoin = "round";
	for (const label of labels) {
		if (label.kind === "biome") {
			const size = 21 * scale;
			context.font = `600 ${size}px ${serif}`;
			const gap = size * 0.34;
			const letters = [...label.text];
			let width = -gap;
			for (const letter of letters)
				width += context.measureText(letter).width + gap;
			let at = label.px - width / 2;
			context.textAlign = "left";
			context.lineWidth = 3 * scale;
			context.strokeStyle = "rgba(244,236,214,0.7)";
			context.fillStyle =
				label.state === "walked"
					? "rgba(58,48,36,0.82)"
					: "rgba(120,106,84,0.5)";
			for (const letter of letters) {
				context.strokeText(letter, at, label.py);
				context.fillText(letter, at, label.py);
				at += context.measureText(letter).width + gap;
			}
			continue;
		}
		const visited = label.state === "visited";
		const radius = 5 * scale;
		context.beginPath();
		context.arc(label.px, label.py, radius, 0, Math.PI * 2);
		context.lineWidth = 1.6 * scale;
		context.strokeStyle = "rgba(48,38,28,0.9)";
		if (visited) {
			context.fillStyle = "rgba(244,236,214,1)";
			context.fill();
			context.stroke();
			context.beginPath();
			context.arc(label.px, label.py, radius * 0.45, 0, Math.PI * 2);
			context.fillStyle = "rgba(48,38,28,0.95)";
			context.fill();
		} else {
			context.setLineDash([2.4 * scale, 2.4 * scale]);
			context.stroke();
			context.setLineDash([]);
		}
		context.font = `${visited ? "700" : "italic 600"} ${15 * scale}px ${serif}`;
		context.textAlign = "left";
		context.lineWidth = 3.2 * scale;
		context.strokeStyle = "rgba(244,236,214,0.85)";
		context.fillStyle = visited ? "rgba(36,28,20,0.95)" : "rgba(74,62,48,0.85)";
		context.strokeText(label.text, label.px + radius + 4 * scale, label.py);
		context.fillText(label.text, label.px + radius + 4 * scale, label.py);
	}
	context.restore();
}
