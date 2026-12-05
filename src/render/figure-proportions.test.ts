import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { proportionFigure } from "./figure-proportions";

test("keeps the head's size when the shoulders widen", () => {
	const scene = new Scene(new NullEngine());
	const node = (name: string, parent: TransformNode | null, y: number) => {
		const joint = new TransformNode(name, scene);
		joint.parent = parent;
		joint.position.y = y;
		return joint;
	};
	const root = node("root", null, 0);
	const hips = node("hips", root, 1);
	const chest = node("chest", node("spine", hips, 0.2), 0.3);
	const head = node("head", node("neck", chest, 0.3), 0.1);
	node("top", head, 0.2);
	for (const side of ["L", "R"]) {
		node(`hand.${side}`, node(`upperarm.${side}`, chest, 0.2), 0.3);
		node(`foot.${side}`, node(`thigh.${side}`, hips, -0.5), -0.5);
	}
	const size = () => {
		root.computeWorldMatrix(true);
		for (const joint of root.getDescendants(false) as TransformNode[])
			joint.computeWorldMatrix(true);
		const scale = new Vector3();
		head.getWorldMatrix().decompose(scale);
		return scale;
	};
	const values = { build: 0, height: 1, legs: 1, arms: 1, head: 1 };
	proportionFigure(root, [], { ...values, shoulders: 1 });
	const before = size();
	proportionFigure(root, [], { ...values, shoulders: 1.3 });
	const after = size();
	expect(after.x).toBeCloseTo(before.x, 5);
	expect(after.y).toBeCloseTo(before.y, 5);
	expect(after.z).toBeCloseTo(before.z, 5);
	// The chest itself still widens.
	expect(chest.scaling.x).toBeCloseTo(1.3, 5);
	scene.getEngine().dispose();
});
