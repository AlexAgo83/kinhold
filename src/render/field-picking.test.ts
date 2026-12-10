import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { fieldPicking } from "./field-picking";

test("an anchor projected after the draw sits on the figure as drawn in that same frame", () => {
	const engine = new NullEngine({
		renderWidth: 800,
		renderHeight: 600,
		textureSize: 256,
		deterministicLockstep: false,
		lockstepMaxSteps: 1,
	});
	const scene = new Scene(engine);
	const camera = new FreeCamera("camera", new Vector3(0, 10, -10), scene);
	camera.setTarget(Vector3.Zero());
	const figure = new TransformNode("figure", scene);
	const canvas = { clientWidth: 800, clientHeight: 600 } as HTMLCanvasElement;
	const { project } = fieldPicking(canvas, scene, camera);
	scene.render();
	// One tick: the figure walks and the following camera moves with it, then the frame is drawn.
	figure.position.set(3, 0, 2);
	camera.position.set(3, 10, -8);
	camera.setTarget(figure.position);
	const early = project(figure.position);
	scene.render();
	const anchor = project(figure.position);
	// The camera looks straight at the figure, so the frame drawn puts it at the centre of the screen.
	expect(anchor.x).toBeCloseTo(400, 3);
	expect(anchor.y).toBeCloseTo(300, 3);
	// Placed before the draw, the same anchor would read last frame's camera: the stutter a bar showed while walking.
	expect(
		Math.abs(early.x - anchor.x) + Math.abs(early.y - anchor.y),
	).toBeGreaterThan(10);
	engine.dispose();
});
