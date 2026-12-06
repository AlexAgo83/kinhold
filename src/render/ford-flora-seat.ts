import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";

type Point = { x: number; y: number; z: number };

/**
 * The corners and centre of a model's base, in model units. Flora files are sets of several clumps
 * or stones laid out up to a few metres from the origin, so the base is read from the geometry.
 */
export function baseFootprint(parts: Pick<Mesh, "getVerticesData">[]): Point[] {
	const arrays = parts.map((part) => part.getVerticesData("position") ?? []);
	// Copied, not spread: a tree's vertices overflow the call stack as push() arguments.
	const points = new Float32Array(
		arrays.reduce((sum, array) => sum + array.length, 0),
	);
	let offset = 0;
	for (const array of arrays) {
		points.set(array, offset);
		offset += array.length;
	}
	return footprintOf(points);
}

export function footprintOf(positions: ArrayLike<number>): Point[] {
	let bottom = Infinity;
	let top = -Infinity;
	for (let i = 1; i < positions.length; i += 3) {
		bottom = Math.min(bottom, positions[i] ?? 0);
		top = Math.max(top, positions[i] ?? 0);
	}
	if (!Number.isFinite(bottom)) return [{ x: 0, y: 0, z: 0 }];
	// Only geometry near the ground counts: a canopy or an overhanging leaf must not widen the base.
	const band = bottom + Math.max(0.05, 0.15 * (top - bottom));
	let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
	for (let i = 0; i + 2 < positions.length; i += 3) {
		if ((positions[i + 1] ?? 0) > band) continue;
		const x = positions[i] ?? 0;
		const z = positions[i + 2] ?? 0;
		[x0, x1, z0, z1] = [
			Math.min(x0, x),
			Math.max(x1, x),
			Math.min(z0, z),
			Math.max(z1, z),
		];
	}
	return [
		{ x: (x0 + x1) / 2, y: bottom, z: (z0 + z1) / 2 },
		{ x: x0, y: bottom, z: z0 },
		{ x: x1, y: bottom, z: z0 },
		{ x: x0, y: bottom, z: z1 },
		{ x: x1, y: bottom, z: z1 },
	];
}

/**
 * Seat a plant so no part of its base floats. Plants other than trees lean with the ground under
 * their footprint, so a wide set of clumps lies along the slope instead of bridging it.
 */
export function seatPlant(
	height: (x: number, z: number) => number,
	x: number,
	z: number,
	base: Point[],
	size: number,
	rotation: Quaternion,
	follow: boolean,
) {
	const radius = Math.max(
		0.1,
		...base.map((point) => Math.hypot(point.x, point.z) * size),
	);
	let turned = rotation;
	if (follow) {
		const dx = (height(x + radius, z) - height(x - radius, z)) / (2 * radius);
		const dz = (height(x, z + radius) - height(x, z - radius)) / (2 * radius);
		const normal = new Vector3(-dx, 1, -dz).normalize();
		const axis = new Vector3(normal.z, 0, -normal.x);
		if (axis.length() > 1e-6)
			turned = Quaternion.RotationAxis(
				axis.normalize(),
				Math.acos(normal.y),
			).multiply(rotation);
	}
	let y = Infinity;
	for (const point of base) {
		const at = new Vector3(point.x, point.y, point.z)
			.scaleInPlace(size)
			.applyRotationQuaternionInPlace(turned);
		y = Math.min(y, height(x + at.x, z + at.z) - at.y);
	}
	return { y, rotation: turned };
}
