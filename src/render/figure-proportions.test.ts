import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { proportionFigure } from "./figure-proportions";

test("widens the shoulders without resizing the head or the arms", () => {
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
		const arm = node(`upperarm.${side}`, chest, 0.2);
		arm.position.x = side === "L" ? 0.15 : -0.15;
		// Arms rest rotated in the chest's frame: a scaled chest would shear them.
		arm.rotation.z = side === "L" ? -1.2 : 1.2;
		node(`hand.${side}`, arm, 0.3);
		node(`foot.${side}`, node(`thigh.${side}`, hips, -0.5), -0.5);
	}
	const arm = scene.getTransformNodeByName("upperarm.L") as TransformNode;
	const size = (joint = head) => {
		root.computeWorldMatrix(true);
		for (const joint of root.getDescendants(false) as TransformNode[])
			joint.computeWorldMatrix(true);
		const scale = new Vector3();
		joint.getWorldMatrix().decompose(scale);
		return scale;
	};
	const values = { build: 0, height: 1, legs: 1, arms: 1, head: 1 };
	proportionFigure(root, [], { ...values, shoulders: 1 });
	const before = size();
	const armBefore = size(arm);
	proportionFigure(root, [], { ...values, shoulders: 1.3 });
	const after = size();
	const armAfter = size(arm);
	expect(after.x).toBeCloseTo(before.x, 5);
	expect(after.y).toBeCloseTo(before.y, 5);
	expect(after.z).toBeCloseTo(before.z, 5);
	for (const axis of ["x", "y", "z"] as const)
		expect(armAfter[axis]).toBeCloseTo(armBefore[axis], 5);
	expect(arm.position.x).toBeCloseTo(0.15 * 1.3, 5);
	proportionFigure(root, [], { ...values, shoulders: 1 });
	expect(arm.position.x).toBeCloseTo(0.15, 5);
	scene.getEngine().dispose();
});
