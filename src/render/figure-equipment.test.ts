import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { MorphTarget } from "@babylonjs/core/Morph/morphTarget.js";
import { MorphTargetManager } from "@babylonjs/core/Morph/morphTargetManager.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { bakeHairFit, outfitNodes, wear } from "./figure-equipment";

test("fits the worn hairstyle and beard to the chosen face", () => {
	const scene = new Scene(new NullEngine());
	const root = new TransformNode("root", scene);
	const fitted = (name: string) => {
		const mesh = new Mesh(name, scene);
		mesh.parent = root;
		mesh.setVerticesData("position", [0, 0, 0, 1, 0, 0, 0, 1, 0]);
		const targets = new MorphTargetManager(scene);
		for (const [i, face] of ["face-b", "face-c"].entries()) {
			const target = new MorphTarget(face, 0, scene);
			target.setPositions([0, 0, i, 1, 0, i, 0, 1, i]);
			targets.addTarget(target);
		}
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

test("bakes the worn hair's fit and drops the shape keys of every hairstyle", () => {
	const scene = new Scene(new NullEngine());
	const root = new TransformNode("root", scene);
	const meshes = ["hair-crop", "hair-long"].map((name) => {
		const mesh = new Mesh(name, scene);
		mesh.parent = root;
		mesh.setVerticesData("position", [0, 0, 0, 1, 0, 0, 0, 1, 0]);
		const targets = new MorphTargetManager(scene);
		const target = new MorphTarget("face-c", 0, scene);
		target.setPositions([0, 0, 1, 1, 0, 1, 0, 1, 1]);
		targets.addTarget(target);
		mesh.morphTargetManager = targets;
		return mesh;
	});
	const outfit = outfitNodes(root);
	wear(outfit, new Set(), "face-c", "crop");
	bakeHairFit(outfit);
	const [crop, long] = meshes;
	expect(crop?.getVerticesData("position")?.[2]).toBe(1);
	expect(long?.getVerticesData("position")?.[2]).toBe(0);
	expect(crop?.morphTargetManager).toBeNull();
	expect(long?.morphTargetManager).toBeNull();
	scene.getEngine().dispose();
});

test("hides covered skin and restores it when the garment is removed", () => {
	const scene = new Scene(new NullEngine());
	const root = new TransformNode("root", scene);
	const part = (name: string) => {
		const mesh = new Mesh(name, scene);
		mesh.parent = root;
		return mesh;
	};
	const shirt = part("garment-tunic");
	const torso = part("skin-tunic");
	const waist = part("skin-trousers+tunic");
	const arm = part("skin");
	const outfit = outfitNodes(root);
	wear(outfit, new Set(["tunic"]));
	expect([shirt, torso, waist, arm].map((mesh) => mesh.isEnabled())).toEqual([
		true,
		false,
		false,
		true,
	]);
	wear(outfit, new Set(["trousers"]));
	expect([shirt, torso, waist, arm].map((mesh) => mesh.isEnabled())).toEqual([
		false,
		true,
		false,
		true,
	]);
	wear(outfit, new Set());
	expect(waist.isEnabled()).toBe(true);
	scene.getEngine().dispose();
});
