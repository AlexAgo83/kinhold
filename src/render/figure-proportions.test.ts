import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { MorphTarget } from "@babylonjs/core/Morph/morphTarget.js";
import { MorphTargetManager } from "@babylonjs/core/Morph/morphTargetManager.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { proportionFigure } from "./figure-proportions";

test("widens the shoulders through shape keys, never the head or the arms", () => {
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
	const body = new Mesh("skin", scene);
	body.parent = root;
	body.morphTargetManager = new MorphTargetManager(scene);
	for (const name of ["shoulders-narrow", "shoulders-wide"])
		body.morphTargetManager.addTarget(new MorphTarget(name, 0, scene));
	const influence = (name: string) =>
		body.morphTargetManager?.getTargetByName(name)?.influence;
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
	proportionFigure(root, [], { ...values, shoulders: 1.25 });
	const after = size();
	const armAfter = size(arm);
	for (const axis of ["x", "y", "z"] as const) {
		expect(after[axis]).toBeCloseTo(before[axis], 5);
		expect(armAfter[axis]).toBeCloseTo(armBefore[axis], 5);
	}
	expect(influence("shoulders-wide")).toBeCloseTo(1, 5);
	expect(influence("shoulders-narrow")).toBe(0);
	proportionFigure(root, [], { ...values, shoulders: 0.9 });
	expect(influence("shoulders-narrow")).toBeCloseTo(0.5, 5);
	expect(influence("shoulders-wide")).toBe(0);
	scene.getEngine().dispose();
});
