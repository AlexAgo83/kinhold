import type { MapPoint } from "../sim/point";

/**
 * Where the camera stands on the plan and which way it looks (a bearing, 0 is north), with half the angle it sees and
 * how far ahead it sees the ground, in metres.
 */
export type MapCamera = {
	x: number;
	y: number;
	yaw: number;
	halfAngle: number;
	reach: number;
};

/** The ground the cone stands for, in metres: a few steps at the closest, the far plain when the view meets the sky. */
export const nearestReach = 30;
export const farthestReach = 2000;
/** And its length on the map, in pixels: readable at the widest zoom, never filling the map. */
export const shortestCone = 28;
export const longestCone = 260;
const narrowest = 0.12;
const widest = 1.4;

/** Half the horizontal angle a camera sees, from its vertical field of view and the picture's width over height. */
export function halfAngleOf(fov: number, aspect: number) {
	const half = Math.atan(Math.tan(fov / 2) * Math.max(0.1, aspect));
	return Math.min(widest, Math.max(narrowest, half));
}

/**
 * How far from its foot a camera sees the ground: where the top of its picture (`fov` is the vertical field) meets
 * the plane of the point it looks at, `height` metres below it and `ahead` metres away on the plan. A view whose top
 * reaches the horizon sees the far plain.
 */
export function groundReach(height: number, ahead: number, fov: number) {
	const top = Math.atan2(height, ahead) - fov / 2;
	const reach = top > 0 ? height / Math.tan(top) : farthestReach;
	return Math.min(farthestReach, Math.max(nearestReach, reach));
}

/**
 * The camera as the map shows it, from the ears the render layer already keeps: its position, the direction it
 * looks along and the point it looks at, in world units where the plan's y is the world's z. A camera looking
 * straight down has no heading.
 */
export function cameraOnMap(
	listener: {
		position: readonly [number, number, number];
		forward: readonly [number, number, number];
		target: readonly [number, number, number];
	},
	fov: number,
	aspect: number,
): MapCamera | undefined {
	const [x, y, z] = listener.position;
	const [forwardX, , forwardZ] = listener.forward;
	if (Math.hypot(forwardX, forwardZ) < 1e-3) return undefined;
	const [targetX, targetY, targetZ] = listener.target;
	return {
		x,
		y: z,
		yaw: Math.atan2(forwardX, forwardZ),
		halfAngle: halfAngleOf(fov, aspect),
		reach: groundReach(y - targetY, Math.hypot(targetX - x, targetZ - z), fov),
	};
}

/** The metres the cone reaches on a map at this zoom: the camera's reach, kept between a readable and a modest length. */
export function coneMetres(camera: MapCamera, metresPerPixel: number) {
	const pixels = Math.min(
		longestCone,
		Math.max(shortestCone, camera.reach / metresPerPixel),
	);
	return pixels * metresPerPixel;
}

/** The cone's corners in plan metres, ordered from the camera to its left and right edges as seen in the game. */
export function cameraCone(
	camera: MapCamera,
	metres: number,
): [MapPoint, MapPoint, MapPoint] {
	const edge = (bearing: number): MapPoint => ({
		x: camera.x + Math.sin(bearing) * metres,
		y: camera.y + Math.cos(bearing) * metres,
	});
	return [
		{ x: camera.x, y: camera.y },
		edge(camera.yaw + camera.halfAngle),
		edge(camera.yaw - camera.halfAngle),
	];
}

/**
 * Tells, call after call, whether the camera has moved enough to redraw: a metre or a few thousandths of a radian, so a
 * settled camera costs no redraw.
 */
export function watchCamera() {
	const seen = { x: Number.NaN, y: Number.NaN, yaw: Number.NaN };
	return (camera: MapCamera | undefined) => {
		const x = camera ? Math.round(camera.x) : Number.NaN;
		const y = camera ? Math.round(camera.y) : Number.NaN;
		const yaw = camera ? Math.round(camera.yaw * 500) : Number.NaN;
		// Object.is, so a camera that is still missing is not a move every frame (NaN is never equal to itself).
		const moved =
			!Object.is(x, seen.x) ||
			!Object.is(y, seen.y) ||
			!Object.is(yaw, seen.yaw);
		Object.assign(seen, { x, y, yaw });
		return moved;
	};
}
