import type { MapPoint } from "../sim/point";

/** Where the camera stands on the plan and which way it looks (a bearing, 0 is north), with half the angle it sees. */
export type MapCamera = {
	x: number;
	y: number;
	yaw: number;
	halfAngle: number;
};

/** How long the view cone is on the map, in pixels, whatever the zoom. */
const coneLength = 96;
const narrowest = 0.12;
const widest = 1.4;

/** Half the horizontal angle a camera sees, from its vertical field of view and the picture's width over height. */
export function halfAngleOf(fov: number, aspect: number) {
	const half = Math.atan(Math.tan(fov / 2) * Math.max(0.1, aspect));
	return Math.min(widest, Math.max(narrowest, half));
}

/**
 * The camera as the map shows it, from the ears the render layer already keeps: its position and the direction it
 * looks along, in world units where the plan's y is the world's z. A camera looking straight down has no heading.
 */
export function cameraOnMap(
	listener: {
		position: readonly [number, number, number];
		forward: readonly [number, number, number];
	},
	fov: number,
	aspect: number,
): MapCamera | undefined {
	const [forwardX, , forwardZ] = listener.forward;
	if (Math.hypot(forwardX, forwardZ) < 1e-3) return undefined;
	return {
		x: listener.position[0],
		y: listener.position[2],
		yaw: Math.atan2(forwardX, forwardZ),
		halfAngle: halfAngleOf(fov, aspect),
	};
}

/** The metres the cone reaches at a zoom, so it keeps the same size on the screen. */
export function coneMetres(metresPerPixel: number) {
	return coneLength * metresPerPixel;
}

/** The three corners of the view cone in the plan: the camera, then the left and the right edge `metres` away. */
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
		edge(camera.yaw - camera.halfAngle),
		edge(camera.yaw + camera.halfAngle),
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
