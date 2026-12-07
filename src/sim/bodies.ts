import type { MapPoint } from "./point";

/**
 * Bodies as the fight sees them, measured from the models at the scale the game draws them (`src/app/fighter-bodies.test.ts`
 * reads the model files and holds these to them): a man (raider or member) is a circle
 * 0.8 m across, shoulders and elbows; a wolf (`assets/ford/wolf.glb`, 2.44 m nose to tail, 0.47 m wide) is
 * three circles along its heading, haunches, chest and head, the tail left out. The head reaches the snout,
 * 1.13 m ahead of the wolf's centre: without it a biting wolf's head was drawn inside its prey.
 */
export const manRadius = 0.4;
/** Each wolf circle: how far ahead of the wolf's centre it sits, and its radius, in metres. */
export const wolfCircles = [
	{ ahead: -0.35, radius: 0.3 },
	{ ahead: 0.4, radius: 0.3 },
	{ ahead: 0.9, radius: 0.22 },
] as const;

/**
 * Each kind's body as picking sees it too: every circle stands as a vertical capsule from the ground to the
 * kind's height (a figure is drawn 1.8 m tall; a wolf's raised head reaches 1.17 m at the scale it is drawn).
 * The render layer keeps a copy its type holds to these numbers.
 */
export const bodyShapes = {
	man: { height: 1.8, circles: [{ ahead: 0, radius: manRadius }] },
	wolf: { height: 1.17, circles: wolfCircles },
} as const;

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
	return wolfCircles.map(({ ahead, radius }) => ({
		x: body.x + forward.x * ahead,
		y: body.y + forward.y * ahead,
		radius,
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
