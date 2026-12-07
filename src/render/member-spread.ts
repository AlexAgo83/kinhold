import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";

/** How far apart members' figures stand at least: a man's body as the fight sees it (`manRadius` in `src/sim/bodies.ts`, twice). */
export const figureSpacing = 0.8;

/** The members' figures drawn in each scene, so each can keep clear of the others. */
const crowds = new WeakMap<Scene, TransformNode[]>();

/** Adds a member's figure to its scene's crowd, and returns the crowd. */
export function joinCrowd(scene: Scene, figure: TransformNode) {
	const crowd = crowds.get(scene) ?? [];
	crowd.push(figure);
	crowds.set(scene, crowd);
	return crowd;
}

/** The members' figures drawn in a scene. */
export const crowdOf = (scene: Scene): readonly TransformNode[] =>
	crowds.get(scene) ?? [];

/**
 * Parts a member's figure from the others it sinks into, half each, as drawn only: the orders and the positions
 * the movement simulation keeps are left alone, so the figures ease back onto them once there is room. Two
 * figures on one spot part along the x axis.
 */
export function partFigure(
	figure: TransformNode,
	crowd: readonly TransformNode[],
) {
	const apart = figureSpacing;
	for (const other of crowd) {
		if (other === figure || !other.isEnabled()) continue;
		const dx = other.position.x - figure.position.x;
		const dz = other.position.z - figure.position.z;
		const gap = Math.hypot(dx, dz);
		if (gap >= apart) continue;
		const [x, z] = gap > 1e-6 ? [dx / gap, dz / gap] : [1, 0];
		const half = (apart - gap) / 2;
		figure.position.x -= x * half;
		figure.position.z -= z * half;
		other.position.x += x * half;
		other.position.z += z * half;
	}
}
