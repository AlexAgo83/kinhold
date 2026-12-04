import type { Camera } from "@babylonjs/core/Cameras/camera.js";
import "@babylonjs/core/Culling/ray.js";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { CombatPoint } from "../sim/combat-types";

const world = Matrix.Identity();

export const pawnPickRadius = 19;

export function fieldPicking(
	canvas: HTMLCanvasElement,
	scene: Scene,
	camera: Camera,
) {
	const engine = scene.getEngine();
	return {
		project(position: Vector3) {
			const viewport = camera.viewport.toGlobal(
				engine.getRenderWidth(),
				engine.getRenderHeight(),
			);
			const point = Vector3.Project(
				position,
				world,
				scene.getTransformMatrix(),
				viewport,
			);
			return {
				x: (point.x * canvas.clientWidth) / viewport.width,
				y: (point.y * canvas.clientHeight) / viewport.height,
				visible: point.z >= 0 && point.z <= 1,
			};
		},
		ray(point: CombatPoint) {
			// Babylon divides by hardware scaling, so convert CSS pixels back to that input space.
			const level = engine.getHardwareScalingLevel();
			return scene.createPickingRay(
				(point.x * engine.getRenderWidth() * level) / canvas.clientWidth,
				(point.y * engine.getRenderHeight() * level) / canvas.clientHeight,
				world,
				camera,
			);
		},
	};
}

export function selectionRing(scene: Scene, root: TransformNode) {
	const ring = CreateTorus(
		"selection",
		{ diameter: 1.05, thickness: 0.075, tessellation: 20 },
		scene,
	);
	ring.parent = root;
	ring.position.y = 0.12;
	return ring;
}
