import type { MapPoint } from "../point";
import { seededRandom } from "../random";
import type { Ruin, Tier } from "./camp";
import { pointOf } from "./live";

/**
 * The places of the history as the live game draws them (docs/design/world-history-places.md): from what a record
 * says (a tier, or a ruin's age and peak) a deterministic list of boxes, in metres from the place's centre. The render
 * turns each into an instance of one unit box; nothing here knows a mesh. The same record always gives the same layout.
 */

export type PieceKind = "wall" | "roof" | "post" | "stone" | "hearth" | "stele";

type Piece = {
	kind: PieceKind;
	/** Metres east and south of the centre. */
	x: number;
	y: number;
	/** Width, depth and height in metres; the box stands on the ground. */
	w: number;
	d: number;
	h: number;
	/** Turn about the vertical, and lean about the box's own width axis, in radians. */
	turn: number;
	lean: number;
	/** 0 to 1: how weathered and mossed (ruins), or the variation of a colour (living places). */
	age: number;
};

/** A whole hut of a living place, for the renderer that has a model of it: where it stands, which way, how wide. */
export type Hut = { x: number; y: number; turn: number; size: number };

export type Place = {
	id: string;
	at: MapPoint;
	pieces: Piece[];
	/** The huts of a living place; their walls and roofs are also among the pieces, as boxes. */
	huts: Hut[];
};

/** A place the player may meet: a living settlement of a tier, or a ruin that fell some years ago. */
export type PlaceRecord =
	| { kind: "settlement"; camp: number; cell: number; tier: Tier }
	| { kind: "ruin"; camp: number; cell: number; years: number; peak: number };

export const placeId = (record: PlaceRecord) =>
	`${record.kind === "ruin" ? "r" : "s"}${record.camp}`;

/** How far from the player a place is drawn, in metres. */
export const placeRadius = 700;

/** Years since a ruin's camp ended, at the last step of the history. */
export const ruinYears = (ruin: Ruin, finalStep: number) =>
	Math.max(0, Math.floor((finalStep - ruin.endStep) / 4));

const around = (rng: () => number, radius: number, spread: number) => {
	const angle = rng() * Math.PI * 2;
	const reach = radius + rng() * spread;
	return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, angle };
};

/** A hut: four walls round a floor, a gable roof of two slopes, a door gap on one side. */
function hut(
	pieces: Piece[],
	huts: Hut[],
	rng: () => number,
	x: number,
	y: number,
	turn: number,
	size: number,
	tall: number,
) {
	const w = 4 * size;
	const d = 3.4 * size;
	huts.push({ x, y, turn, size });
	const rot = (px: number, py: number) => ({
		x: x + px * Math.cos(turn) - py * Math.sin(turn),
		y: y + px * Math.sin(turn) + py * Math.cos(turn),
	});
	const wall = (px: number, py: number, ww: number, dd: number) => {
		const at = rot(px, py);
		pieces.push({
			kind: "wall",
			...at,
			w: ww,
			d: dd,
			h: tall,
			turn,
			lean: 0,
			age: rng(),
		});
	};
	wall(0, -d / 2, w, 0.3);
	wall(-w / 2, 0, 0.3, d);
	wall(w / 2, 0, 0.3, d);
	wall(-w / 4, d / 2, w / 2 - 0.4, 0.3);
	wall(w / 4 + 0.2, d / 2, w / 2 - 0.4, 0.3);
	for (const side of [-1, 1]) {
		const at = rot(0, side * (d / 4));
		pieces.push({
			kind: "roof",
			...at,
			w,
			d: d / 2 + 0.6,
			h: 0.25,
			turn,
			lean: side * 0.5,
			age: rng(),
			// The slopes start at the wall tops.
		});
	}
}

/** A hearth ring of stones round a fire place. */
function hearth(pieces: Piece[], x: number, y: number) {
	pieces.push({
		kind: "hearth",
		x,
		y,
		w: 1.6,
		d: 1.6,
		h: 0.25,
		turn: 0,
		lean: 0,
		age: 0,
	});
}

/** Posts in a ring, a gate gap left on the south side. */
function palisade(pieces: Piece[], rng: () => number, radius: number) {
	const posts = Math.round((Math.PI * 2 * radius) / 2.2);
	for (let i = 0; i < posts; i++) {
		const angle = (i / posts) * Math.PI * 2;
		if (Math.abs(Math.sin(angle - Math.PI / 2)) < 0.07) continue;
		pieces.push({
			kind: "post",
			x: Math.cos(angle) * radius,
			y: Math.sin(angle) * radius,
			w: 0.35,
			d: 0.35,
			h: 2.6 + rng() * 0.8,
			turn: angle,
			lean: 0,
			age: rng(),
		});
	}
}

function livingPlace(
	record: PlaceRecord & { kind: "settlement" },
	rng: () => number,
) {
	const pieces: Piece[] = [];
	const huts: Hut[] = [];
	if (record.tier === "camp") return { pieces, huts };
	const houses =
		record.tier === "hamlet" ? 4 + ((rng() * 4) | 0) : 10 + ((rng() * 6) | 0);
	const inner = record.tier === "hamlet" ? 9 : 14;
	hearth(pieces, 0, 0);
	for (let i = 0; i < houses; i++) {
		// Loosely round the fire in a hamlet, in two rings in a village.
		const ring = record.tier === "village" && i % 2 ? inner + 12 : inner;
		const place = around(rng, ring, record.tier === "hamlet" ? 8 : 4);
		hut(
			pieces,
			huts,
			rng,
			place.x,
			place.y,
			place.angle + Math.PI / 2,
			0.9 + rng() * 0.3,
			2.2,
		);
	}
	if (record.tier === "village") palisade(pieces, rng, 38);
	return { pieces, huts };
}

/**
 * A ruin: its buildings as the history left them. Under 50 years the walls stand and the roofs are gone; to 300 the
 * walls are breached and low; past 300 heaps of blocks remain and a stele. The older, the more weathered (`age`).
 */
function ruinPlace(record: PlaceRecord & { kind: "ruin" }, rng: () => number) {
	const pieces: Piece[] = [];
	const decay = Math.min(1, record.years / 300);
	const houses = Math.max(2, Math.min(10, Math.round(record.peak / 4)));
	for (let i = 0; i < houses; i++) {
		const place = around(rng, 6 + i * 2.2, 6);
		const w = 3.6 + rng();
		const d = 3 + rng();
		const turn = place.angle;
		const segments: [number, number, number, number][] = [
			[0, -d / 2, w, 0.3],
			[0, d / 2, w, 0.3],
			[-w / 2, 0, 0.3, d],
			[w / 2, 0, 0.3, d],
		];
		for (const [px, py, ww, dd] of segments) {
			if (rng() < decay * 0.7) {
				// A fallen wall is a low heap of blocks.
				pieces.push({
					kind: "stone",
					x: place.x + px,
					y: place.y + py,
					w: ww + 0.6,
					d: dd + 0.8,
					h: 0.3 + rng() * 0.4,
					turn: rng() * 3,
					lean: 0,
					age: Math.min(1, decay + rng() * 0.2),
				});
				continue;
			}
			pieces.push({
				kind: "wall",
				x: place.x + px,
				y: place.y + py,
				w: ww,
				d: dd,
				h: 2.2 * (1 - decay * 0.75) * (0.5 + rng() * 0.5),
				turn,
				lean: (rng() - 0.5) * decay * 0.5,
				age: Math.min(1, decay + rng() * 0.25),
			});
		}
	}
	for (let i = 0; i < 4 + houses * 2; i++) {
		const spot = around(rng, 4, 16);
		pieces.push({
			kind: "stone",
			x: spot.x,
			y: spot.y,
			w: 0.5 + rng() * 0.8,
			d: 0.5 + rng() * 0.8,
			h: 0.25 + rng() * 0.35,
			turn: rng() * 3,
			lean: 0,
			age: Math.min(1, decay + 0.15),
		});
	}
	hearth(pieces, 0, 0);
	if (record.years > 300)
		pieces.push({
			kind: "stele",
			x: 3,
			y: 3,
			w: 0.6,
			d: 0.3,
			h: 2,
			turn: 0.3,
			lean: 0.1,
			age: 1,
		});
	return pieces;
}

/** The layout of a place from its record: the same record always gives the same pieces. */
export function placeOf(record: PlaceRecord): Place {
	const rng = seededRandom(
		record.cell * 31 + record.camp * 7 + (record.kind === "ruin" ? 1 : 2),
	);
	return {
		id: placeId(record),
		at: pointOf(record.cell),
		...(record.kind === "ruin"
			? { pieces: ruinPlace(record, rng), huts: [] }
			: livingPlace(record, rng)),
	};
}

/**
 * Where a person sleeps in a place: the floor of a hut, the middle of the two slopes of its roof, and a little to one
 * side for each person past the first in the same hut. Empty for a place with no huts (a camp, a ruin), where people
 * keep their open-air beds.
 */
export function bedsOf(place: Place, people: number): MapPoint[] {
	const slopes = place.pieces.filter((piece) => piece.kind === "roof");
	const huts: MapPoint[] = [];
	for (let i = 0; i + 1 < slopes.length; i += 2) {
		const a = slopes[i] as Piece;
		const b = slopes[i + 1] as Piece;
		huts.push({
			x: place.at.x + (a.x + b.x) / 2,
			y: place.at.y + (a.y + b.y) / 2,
		});
	}
	if (huts.length === 0) return [];
	return Array.from({ length: people }, (_, i) => {
		const hut = huts[i % huts.length] as MapPoint;
		const second = Math.floor(i / huts.length);
		return { x: hut.x + second * 0.7, y: hut.y };
	});
}

/** The records within `placeRadius` of a point, nearest first. */
export function placesNear(records: readonly PlaceRecord[], at: MapPoint) {
	return records
		.map((record) => {
			const place = pointOf(record.cell);
			return { record, away: Math.hypot(place.x - at.x, place.y - at.y) };
		})
		.filter(({ away }) => away <= placeRadius)
		.sort((a, b) => a.away - b.away || a.record.camp - b.record.camp)
		.map(({ record }) => record);
}
