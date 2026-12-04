import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { MorphTarget } from "@babylonjs/core/Morph/morphTarget.js";
import { MorphTargetManager } from "@babylonjs/core/Morph/morphTargetManager.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { outfitNodes, wear } from "./figure-equipment";

test("fits the worn hairstyle and beard to the chosen face", () => {
	const scene = new Scene(new NullEngine());
	const root = new TransformNode("root", scene);
	const fitted = (name: string) => {
		const mesh = new Mesh(name, scene);
		mesh.parent = root;
		const targets = new MorphTargetManager(scene);
		for (const face of ["face-b", "face-c"])
			targets.addTarget(new MorphTarget(face, 0, scene));
		mesh.morphTargetManager = targets;
		return targets;
	};
	const hair = fitted("hair-crop");
	const beard = fitted("beard-full");
	const outfit = outfitNodes(root);
	wear(outfit, new Set(), "face-c", "crop", "full");
	for (const targets of [hair, beard]) {
		expect(targets.getTarget(0).influence).toBe(0);
		expect(targets.getTarget(1).influence).toBe(1);
	}
	// face-a is the shape the hair was built on: no target applies.
	wear(outfit, new Set(), "face-a", "crop", "full");
	expect(hair.getTarget(1).influence).toBe(0);
	scene.getEngine().dispose();
});
