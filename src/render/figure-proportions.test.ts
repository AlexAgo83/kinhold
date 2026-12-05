import { Bone } from "@babylonjs/core/Bones/bone.js";
import { Skeleton } from "@babylonjs/core/Bones/skeleton.js";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { VertexBuffer } from "@babylonjs/core/Meshes/buffer.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { MorphTarget } from "@babylonjs/core/Morph/morphTarget.js";
import { MorphTargetManager } from "@babylonjs/core/Morph/morphTargetManager.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { figureProportions } from "./figure-proportions";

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
	const joints = [
		head,
		...["L", "R"].map(
			(side) =>
				scene.getTransformNodeByName(`upperarm.${side}`) as TransformNode,
		),
	];
	const body = new Mesh("skin", scene);
	body.parent = root;
	body.morphTargetManager = new MorphTargetManager(scene);
	for (const name of ["shoulders-narrow", "shoulders-wide"])
		body.morphTargetManager.addTarget(new MorphTarget(name, 0, scene));
	const influence = (name: string) =>
		body.morphTargetManager?.getTargetByName(name)?.influence;
	const size = (joint: TransformNode) => {
		root.computeWorldMatrix(true);
		for (const joint of root.getDescendants(false) as TransformNode[])
			joint.computeWorldMatrix(true);
		const scale = new Vector3();
		joint.getWorldMatrix().decompose(scale);
		return scale;
	};
	const values = { build: 0, height: 1, legs: 1, arms: 1, head: 1 };
	const shape = figureProportions(root, []);
	if (!shape) throw new Error("Missing figure rig");
	shape.apply({ ...values, shoulders: 1 });
	const before = joints.map(size);
	for (const [shoulders, wide, narrow] of [
		[1.3, 1, 0],
		[0.875, 0, 0.5],
		[0.75, 0, 1],
	] as const) {
		shape.apply({ ...values, shoulders });
		joints.map(size).forEach((scale, index) => {
			for (const axis of ["x", "y", "z"] as const)
				expect(scale[axis]).toBeCloseTo(before[index]?.[axis] ?? NaN, 5);
		});
		expect(influence("shoulders-wide")).toBeCloseTo(wide, 5);
		expect(influence("shoulders-narrow")).toBeCloseTo(narrow, 5);
	}
	scene.getEngine().dispose();
});

test("moves the shoulder joint so the arm and hand follow the shoulder keys", () => {
	const scene = new Scene(new NullEngine());
	const root = new TransformNode("root", scene);
	const node = (name: string, parent: TransformNode, x: number) => {
		const joint = new TransformNode(name, scene);
		joint.parent = parent;
		joint.position.x = x;
		return joint;
	};
	const chest = node("chest", root, 0);
	node("head", chest, 0);
	for (const side of ["L", "R"]) {
		node(`hand.${side}`, node(`upperarm.${side}`, chest, 0.2), 0.3);
		node(`thigh.${side}`, root, 0);
	}
	const skeleton = new Skeleton("rig", "rig", scene);
	const chestBone = new Bone("chest", skeleton, null, Matrix.Identity());
	for (const name of ["upperarm.L", "forearm.L", "hand.L"])
		new Bone(name, skeleton, chestBone, Matrix.Identity());
	const skin = new Mesh("skin", scene);
	skin.parent = root;
	skin.skeleton = skeleton;
	// Torso, upper arm and hand: the exported key slides the arm but leaves the hand behind.
	const base = [0.1, 0, 0, 0.3, 0, 0, 0.5, 0, 0];
	skin.setVerticesData(VertexBuffer.PositionKind, base);
	skin.setVerticesData(
		VertexBuffer.MatricesIndicesKind,
		[0, 0, 0, 0, 1, 0, 0, 0, 3, 0, 0, 0],
	);
	skin.setVerticesData(
		VertexBuffer.MatricesWeightsKind,
		[1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
	);
	skin.morphTargetManager = new MorphTargetManager(scene);
	const wide = new MorphTarget("shoulders-wide", 0, scene);
	wide.setPositions([0.13, 0, 0, 0.35, 0, 0, 0.5, 0, 0]);
	skin.morphTargetManager.addTarget(wide);
	const values = { build: 0, height: 1, legs: 1, arms: 1, head: 1 };
	const arm = scene.getTransformNodeByName("upperarm.L") as TransformNode;
	for (let prepare = 0; prepare < 2; prepare++) {
		// A second figure sharing the rewritten key still finds the shift.
		const shape = figureProportions(root, []);
		if (!shape) throw new Error("Missing figure rig");
		expect(Array.from(wide.getPositions() ?? [])).toEqual(
			[0.13, 0, 0, 0.3, 0, 0, 0.5, 0, 0].map(Math.fround),
		);
		shape.apply({ ...values, shoulders: 1.3 });
		expect(arm.position.x).toBeCloseTo(0.25, 5);
		shape.apply({ ...values, shoulders: 1 });
		expect(arm.position.x).toBeCloseTo(0.2, 5);
	}
	scene.getEngine().dispose();
});
