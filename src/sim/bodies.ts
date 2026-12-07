import type { MapPoint } from "./point";

/**
 * Bodies as the fight sees them, measured from the models: a man (raider or member) is a circle about 0.8 m
 * across, shoulders and elbows; a wolf (`assets/ford/wolf.glb`, about 2.4 m nose to tail at the scale the
 * game draws it, 0.47 m wide) is two circles along its heading, chest and haunches, the tail left out.
 */
export const manRadius = 0.4;
export const wolfRadius = 0.32;
/** Distance from a wolf's centre to the centre of its chest and haunch circles. */
export const wolfReach = 0.55;

export type Body = MapPoint & {
	/** Radians, as the pack keeps it: 0 faces +y, a quarter turn faces +x. */
	heading: number;
	wolf: boolean;
};

type Circle = MapPoint & { radius: number };

/** The circles a body fills. */
export function circles(body: Body): Circle[] {
	if (!body.wolf) return [{ x: body.x, y: body.y, radius: manRadius }];
	const forward = { x: Math.sin(body.heading), y: Math.cos(body.heading) };
	return [1, -1].map((side) => ({
		x: body.x + forward.x * wolfReach * side,
		y: body.y + forward.y * wolfReach * side,
		radius: wolfRadius,
	}));
}

/**
 * How far two bodies sink into each other, along the deepest pair of circles, and the way to part them: from
 * the first body's centre to the second's (a wolf's chest circle can sit past a man it faces, so the circles'
 * own line could push them through each other). `turn` is the bearing used when the centres share a spot.
 * Depth 0 when they do not touch.
 */
export function overlap(first: Body, second: Body, turn: number) {
	let depth = 0;
	for (const a of circles(first))
		for (const b of circles(second))
			depth = Math.max(
				depth,
				a.radius + b.radius - Math.hypot(b.x - a.x, b.y - a.y),
			);
	const dx = second.x - first.x;
	const dy = second.y - first.y;
	const length = Math.hypot(dx, dy);
	return length > 1e-6
		? { depth, x: dx / length, y: dy / length }
		: { depth, x: Math.cos(turn), y: Math.sin(turn) };
}

/**
 * The bearing offsets, in radians, of hostiles closing on one target, by their rank among its hunters: the
 * first comes straight on, the next ones fan out to either side, so they ring the target instead of piling on
 * one point.
 */
export function slotTurn(rank: number) {
	if (rank === 0) return 0;
	const side = rank % 2 === 1 ? 1 : -1;
	return side * Math.ceil(rank / 2) * 0.95;
}
