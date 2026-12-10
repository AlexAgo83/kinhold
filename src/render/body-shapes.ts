import type { bodyShapes } from "../sim/bodies";
import type { MapPoint } from "../sim/point";

/**
 * The bodies of `src/sim/bodies.ts`, which render may not import as values: the type holds every number here
 * to the simulation's, so the shape a pointer picks is the shape the fight parts.
 */
export const shapes: typeof bodyShapes = {
	man: { height: 1.8, circles: [{ ahead: 0, radius: 0.4 }] },
	wolf: {
		height: 1.17,
		circles: [
			{ ahead: -0.35, radius: 0.3 },
			{ ahead: 0.4, radius: 0.3 },
			{ ahead: 0.9, radius: 0.22 },
		],
	},
	deer: {
		height: 1.5,
		circles: [
			{ ahead: -0.45, radius: 0.3 },
			{ ahead: 0.25, radius: 0.3 },
			{ ahead: 0.75, radius: 0.2 },
		],
	},
};

/** A world point seen on screen: CSS pixels, and depth from the camera, 0 at the near plane to 1 at the far. */
export type Seen = MapPoint & { depth: number; visible: boolean };
/** A body on screen: each capsule as a segment with a radius, in CSS pixels, and the depth of its middle. */
export type OnScreen = {
	parts: { a: MapPoint; b: MapPoint; radius: number }[];
	depth: number;
	visible: boolean;
};

/**
 * Where a body of `kind` stands on screen, standing at `at` (world metres, y up) and facing `heading` (0 faces
 * +z). `right` is the camera's right, a unit vector, to measure each capsule's radius across the view.
 */
export function onScreen(
	project: (x: number, y: number, z: number) => Seen,
	right: { x: number; y: number; z: number },
	at: { x: number; y: number; z: number },
	heading: number,
	kind: keyof typeof shapes,
): OnScreen {
	const { height, circles } = shapes[kind];
	const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
	const middle = project(at.x, at.y + height / 2, at.z);
	// The fight leaves a gap between a wolf's haunches and chest; a column midway between them closes it, so the
	// belly picks too.
	const columns = circles.flatMap((circle, index) => {
		const next = circles[index + 1];
		if (!next) return [circle];
		const radius = Math.min(circle.radius, next.radius);
		const ahead = (circle.ahead + circle.radius + next.ahead - next.radius) / 2;
		return [circle, { ahead, radius }];
	});
	const parts = columns.map(({ ahead, radius }) => {
		const [x, z] = [at.x + sin * ahead, at.z + cos * ahead];
		const low = Math.min(radius, height / 2);
		const centre = project(x, at.y + height / 2, z);
		const side = project(
			x + right.x * radius,
			at.y + height / 2 + right.y * radius,
			z + right.z * radius,
		);
		const a = project(x, at.y + low, z);
		const b = project(x, at.y + height - low, z);
		return {
			a,
			b,
			radius: Math.hypot(side.x - centre.x, side.y - centre.y),
			// A point behind the camera projects mirrored across the screen: such a capsule cannot be picked.
			seen: a.visible && b.visible && centre.visible && side.visible,
		};
	});
	return {
		parts: parts.filter(({ seen }) => seen),
		depth: middle.depth,
		visible: middle.visible,
	};
}

/** How far a screen point lies outside a body's outline, in pixels; 0 or less inside it. */
export function outside(point: MapPoint, body: OnScreen) {
	let gap = Number.POSITIVE_INFINITY;
	for (const { a, b, radius } of body.parts) {
		const [dx, dy] = [b.x - a.x, b.y - a.y];
		const length = dx * dx + dy * dy;
		const t = length
			? Math.max(
					0,
					Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length),
				)
			: 0;
		gap = Math.min(
			gap,
			Math.hypot(point.x - a.x - dx * t, point.y - a.y - dy * t) - radius,
		);
	}
	return gap;
}

/**
 * The index of the body under a screen point, the nearest to the camera when several overlap, or -1. `slack`
 * pixels round each outline keep small far figures easy to pick; a missing body cannot be picked.
 */
export function bodyAt(
	point: MapPoint,
	bodies: readonly (OnScreen | undefined)[],
	slack: number,
) {
	let best = -1;
	let nearest = Number.POSITIVE_INFINITY;
	bodies.forEach((body, index) => {
		if (!body?.visible || outside(point, body) > slack) return;
		if (body.depth < nearest) {
			nearest = body.depth;
			best = index;
		}
	});
	return best;
}
