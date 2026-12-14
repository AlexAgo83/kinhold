/**
 * L0 of the procedural Broad: the fixed layout of docs/design/broad-plan.md as typed data.
 * Coordinates are metres in the plan frame, `x` east and `y` north, the same frame as the start of
 * the baked region, so saved positions stay valid.
 */

export type BiomeId =
	| "lanternfell"
	| "saltmeadow"
	| "ochre-steps"
	| "thistlewake";

/** Weight order everywhere a biome vector is stored. */
export const biomeIds: readonly BiomeId[] = [
	"lanternfell",
	"saltmeadow",
	"ochre-steps",
	"thistlewake",
];

export type Point = readonly [number, number];

export const planMinX = -10240;
export const planMaxX = 22528;
export const planMinY = -16384;
const planMaxY = 16384;
/** The side of one generation tile, the same 1,024 m as the baked Thistlewake tiles. */
const tileSize = 1024;
export const tileColumns = (planMaxX - planMinX) / tileSize;
export const tileRows = (planMaxY - planMinY) / tileSize;
export const tileMinX = planMinX / tileSize;

/** The three drawn biomes; Thistlewake is "everything else", as the plan says. */
export const biomePolygons: Readonly<
	Record<Exclude<BiomeId, "thistlewake">, readonly Point[]>
> = {
	lanternfell: [
		[-10240, 16384],
		[22528, 16384],
		[22528, 12288],
		[14336, 9206],
		[12308, 6164],
		[4116, 7178],
		[-4076, 6164],
		[-10240, 7178],
	],
	saltmeadow: [
		[22528, 12288],
		[22528, -16384],
		[13322, -16384],
		[12308, -8192],
		[11254, -2028],
		[12308, 6164],
		[14336, 9206],
	],
	"ochre-steps": [
		[-10240, -6164],
		[-2048, -7178],
		[4116, -5110],
		[11254, -6164],
		[13322, -16384],
		[-10240, -16384],
	],
};

export type Place = {
	id: string;
	x: number;
	y: number;
};

/** The seven places of the plan, by anchor. */
export const places: readonly Place[] = [
	{ id: "lanternfell", x: 3062, y: 12288 },
	{ id: "furrow-market", x: 7158, y: 3082 },
	{ id: "salt-post", x: 14336, y: -2575 },
	{ id: "the-close", x: 16364, y: 4096 },
	{ id: "prisers-hideout", x: -1034, y: -11274 },
	{ id: "dust-teeth-camps", x: 6144, y: -9206 },
	{ id: "thistlewake-ford", x: 1030, y: 1030 },
];

/** Even-odd point in polygon test. */
export function insidePolygon(
	x: number,
	y: number,
	polygon: readonly Point[],
): boolean {
	let inside = false;
	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
		const [ax, ay] = polygon[i] as Point;
		const [bx, by] = polygon[j] as Point;
		if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
			inside = !inside;
	}
	return inside;
}

/**
 * The squared distance from a point to the edges of a polygon. Squared, so no square root is
 * needed: every operation here is exact IEEE 754 arithmetic (add, multiply, divide, compare).
 */
export function polygonEdgeDistanceSquared(
	x: number,
	y: number,
	polygon: readonly Point[],
): number {
	let best = Number.POSITIVE_INFINITY;
	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
		const [ax, ay] = polygon[j] as Point;
		const [bx, by] = polygon[i] as Point;
		const dx = bx - ax;
		const dy = by - ay;
		const length = dx * dx + dy * dy;
		let t = length === 0 ? 0 : ((x - ax) * dx + (y - ay) * dy) / length;
		t = t < 0 ? 0 : Math.min(t, 1);
		const px = ax + t * dx - x;
		const py = ay + t * dy - y;
		const distance = px * px + py * py;
		if (distance < best) best = distance;
	}
	return best;
}

/**
 * The biome of a point in the fixed plan (no noise): where the plan drew it, which `followBiome` carries from. The game
 * draws each seed's own layout, read with `biomeOf` (biome-layout.ts, M-2246).
 */
export function biomeAt(x: number, y: number): BiomeId {
	for (const id of biomeIds) {
		if (id === "thistlewake") continue;
		if (insidePolygon(x, y, biomePolygons[id])) return id;
	}
	return "thistlewake";
}

/** The tile column and row (the baked Thistlewake numbering) holding a point of the plan frame. */
export function tileOf(x: number, y: number): { x: number; y: number } {
	return { x: Math.floor(x / tileSize), y: Math.floor(y / tileSize) };
}

export function insidePlan(x: number, y: number): boolean {
	return x >= planMinX && x < planMaxX && y >= planMinY && y < planMaxY;
}
