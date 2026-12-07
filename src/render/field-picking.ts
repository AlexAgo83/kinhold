import type { Camera } from "@babylonjs/core/Cameras/camera.js";
import "@babylonjs/core/Culling/ray.js";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { MapPoint } from "../sim/point";
import { type OnScreen, onScreen, type Seen, type shapes } from "./body-shapes";

const world = Matrix.Identity();

/** Pixels of slack round a body's outline when picking it, so a small far figure is still easy to point at. */
export const pawnPickRadius = 4;

/** World to screen: CSS pixels, depth and whether the point is in view. */
export type Project = (position: Vector3) => Seen;

export function fieldPicking(
	canvas: HTMLCanvasElement,
	scene: Scene,
	camera: Camera,
) {
	const engine = scene.getEngine();
	return {
		project(position: Vector3): ReturnType<Project> {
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
				depth: point.z,
				visible: point.z >= 0 && point.z <= 1,
			};
		},
		ray(point: MapPoint) {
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

/** The outline of a body of `kind` standing at `at` and facing `heading`, as the scene's camera sees it. */
export function bodyOnScreen(
	scene: Scene,
	project: Project,
	at: Vector3,
	heading: number,
	kind: keyof typeof shapes,
): OnScreen {
	const right =
		scene.activeCamera?.getDirection(Vector3.Right()) ?? Vector3.Right();
	return onScreen(
		(x, y, z) => project(new Vector3(x, y, z)),
		right,
		at,
		heading,
		kind,
	);
}
