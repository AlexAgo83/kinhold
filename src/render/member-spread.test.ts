import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { manRadius } from "../sim/bodies";
import { joinCrowd, partFigure } from "./member-spread";

test("a member's figure drawn in another parts to a body's width, and one clear of the rest stays put", () => {
	const scene = new Scene(new NullEngine());
	const figure = (x: number, z: number) => {
		const node = new TransformNode("member", scene);
		node.position.set(x, 0, z);
		return joinCrowd(scene, node).at(-1) as TransformNode;
	};
	const [a, b, c, far] = [
		figure(0, 0),
		figure(0, 0),
		figure(0.3, 0.4),
		figure(5, 5),
	];
	for (const one of [a, b, c, far])
		partFigure(one, joinCrowd(scene, one).slice(0, 4));
	for (const [one, other] of [
		[a, b],
		[a, c],
		[b, c],
	] as const)
		expect(Vector3.Distance(one.position, other.position)).toBeGreaterThan(
			manRadius * 2 - 0.2,
		);
	expect(far.position.x).toBe(5);
	scene.getEngine().dispose();
});
