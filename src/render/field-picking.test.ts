import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import {
	fieldPicking,
	plantAt,
	plantPickSlack,
	screenBox,
} from "./field-picking";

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

const box = (
	id: string,
	left: number,
	top: number,
	size: number,
	depth: number,
) => ({
	id,
	left,
	right: left + size,
	top,
	bottom: top + size,
	depth,
});

test("a plant is picked anywhere on its visible box, give or take the slack, and ground beyond it stays ground", () => {
	const bush = [box("bush", 100, 100, 40, 0.5)];
	// The whole visible bush picks it, not only a strip above its anchor.
	for (const point of [
		{ x: 101, y: 101 },
		{ x: 120, y: 120 },
		{ x: 139, y: 139 },
		{ x: 140 + plantPickSlack, y: 120 },
	])
		expect(plantAt(point, bush)).toBe("bush");
	expect(plantAt({ x: 141 + plantPickSlack, y: 120 }, bush)).toBeUndefined();
	expect(plantAt({ x: 120, y: 99 - plantPickSlack }, bush)).toBeUndefined();
});

test("where plants overlap the one nearest the eye wins, then the one whose centre is closest", () => {
	const near = box("near", 100, 100, 40, 0.3);
	const far = box("far", 90, 90, 80, 0.6);
	expect(plantAt({ x: 120, y: 120 }, [far, near])).toBe("near");
	expect(plantAt({ x: 92, y: 92 }, [far, near])).toBe("far");
	const left = box("left", 100, 100, 40, 0.5);
	const right = box("right", 130, 100, 40, 0.5);
	expect(plantAt({ x: 136, y: 120 }, [left, right])).toBe("right");
	expect(plantAt({ x: 128, y: 120 }, [right, left])).toBe("left");
});

test("a world box projects to the screen box of its corners, and none when it is out of view", () => {
	const project = (position: Vector3) => ({
		x: position.x * 10,
		y: -position.y * 10,
		depth: position.z,
		visible: position.z >= 0,
	});
	expect(
		screenBox("bush", new Vector3(-1, 0, 0.2), new Vector3(1, 2, 0.4), project),
	).toMatchObject({ id: "bush", left: -10, right: 10, top: -20, depth: 0.2 });
	expect(
		screenBox("bush", new Vector3(-1, 0, -2), new Vector3(1, 2, -1), project),
	).toBeUndefined();
});
