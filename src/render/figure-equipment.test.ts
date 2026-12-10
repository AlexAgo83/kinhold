import { closeSync, openSync, readSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { MorphTarget } from "@babylonjs/core/Morph/morphTarget.js";
import { MorphTargetManager } from "@babylonjs/core/Morph/morphTargetManager.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import {
	bakeHairFit,
	drawWeapon,
	outfitNodes,
	wear,
	wearsBoots,
} from "./figure-equipment";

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

test("a generated tunic variant hides the torso skin like the tunic and leaves the arms bare", () => {
	const scene = new Scene(new NullEngine());
	const root = new TransformNode("root", scene);
	const part = (name: string) => {
		const mesh = new Mesh(name, scene);
		mesh.parent = root;
		return mesh;
	};
	const tunic = part("garment-tunic");
	const variant = part("garment-tunic-shirt");
	const torso = part("skin-tunic+shirt");
	// Her arms sit under the tunic's long sleeves or an undershirt, not under a short-sleeved variant.
	const arms = part("skin-sleeves+shirt");
	const under = part("garment-shirt@tunic");
	const outfit = outfitNodes(root);
	const state = () =>
		[tunic, variant, torso, arms, under].map((mesh) => mesh.isEnabled());
	wear(outfit, new Set(["tunic", "shirt"]));
	expect(state()).toEqual([true, false, false, false, false]);
	wear(outfit, new Set(["tunic-shirt"]));
	expect(state()).toEqual([false, true, false, true, false]);
	// The undershirt's body is covered by the variant as by the tunic.
	wear(outfit, new Set(["tunic-shirt", "shirt"]));
	expect(state()).toEqual([false, true, false, false, false]);
	wear(outfit, new Set(["shirt"]));
	expect(state()).toEqual([false, false, false, false, true]);
	wear(outfit, new Set());
	expect(state()).toEqual([false, false, true, true, false]);
	// Another variant, the leather and mail armour, hides the same skin.
	const mail = part("garment-tunic-mail");
	wear(outfit, new Set(["tunic-mail"]));
	expect([mail, tunic, torso, arms].map((mesh) => mesh.isEnabled())).toEqual([
		true,
		false,
		false,
		true,
	]);
	scene.getEngine().dispose();
});

test("hangs carried weapons at their sheaths and draws a blade into the hand", () => {
	const scene = new Scene(new NullEngine());
	const root = new TransformNode("root", scene);
	const parts = Object.fromEntries(
		[
			"gear-sword@hip.L",
			"gear-sword-hilt@hip.L",
			"gear-sword@hip.R",
			"gear-sword-hilt@hip.R",
			"gear-sword-blade@hand.R",
			"gear-sword-blade@hand.L",
			"gear-knife@belt",
			"gear-knife-hilt@belt",
			"gear-knife@hip.L",
			"gear-knife-hilt@hip.L",
			"gear-knife-blade@hand.R",
			"garment-helmet",
			"garment-pack@cloak",
			"garment-pack+cloak",
			"garment-cloak",
			"hair-crop",
			"item-rations",
		].map((name) => {
			const made = new TransformNode(name, scene);
			made.parent = root;
			return [name, made];
		}),
	);
	const shown = () =>
		Object.entries(parts)
			.filter(([, part]) => part.isEnabled(false))
			.map(([name]) => name)
			.sort();
	const outfit = outfitNodes(root);

	wear(
		outfit,
		new Set(["sword:leftHand", "knife:tool", "knife:rightHand", "pack"]),
		undefined,
		"crop",
	);
	// A left-hand sword hangs on the right hip, a right-hand knife on the left one, the tool knife on the belt.
	expect(shown()).toEqual([
		"garment-pack@cloak",
		"gear-knife-hilt@belt",
		"gear-knife-hilt@hip.L",
		"gear-knife@belt",
		"gear-knife@hip.L",
		"gear-sword-hilt@hip.R",
		"gear-sword@hip.R",
		"hair-crop",
	]);

	wear(
		outfit,
		new Set(["sword:rightHand", "helmet", "pack", "cloak"]),
		undefined,
		"crop",
	);
	// The helmet hides the hair as the hood does; over the cloak the pack rests on it.
	expect(shown()).toEqual([
		"garment-cloak",
		"garment-helmet",
		"garment-pack+cloak",
		"gear-sword-hilt@hip.L",
		"gear-sword@hip.L",
	]);

	drawWeapon(outfit, "rightHand");
	expect(parts["gear-sword-blade@hand.R"]?.isEnabled(false)).toBe(true);
	expect(parts["gear-sword-hilt@hip.L"]?.isEnabled(false)).toBe(false);
	expect(parts["gear-sword@hip.L"]?.isEnabled(false)).toBe(true);
	drawWeapon(outfit, "rightHand", false);
	expect(parts["gear-sword-blade@hand.R"]?.isEnabled(false)).toBe(false);
	expect(parts["gear-sword-hilt@hip.L"]?.isEnabled(false)).toBe(true);
	scene.getEngine().dispose();
});

test("covers the limbs only where each equipped shell reaches", () => {
	const scene = new Scene(new NullEngine());
	const root = new TransformNode("root", scene);
	const skin = [
		"skin-shins",
		"skin-trousers",
		"skin-boots+trousers",
		"skin-boots",
		"skin-tunic+shirt",
		"skin-shirt",
		"skin-gloves",
	] as const;
	const drawn = (name: string) => {
		const part = new TransformNode(name, scene);
		part.parent = root;
		return part;
	};
	const skinNodes = skin.map(drawn);
	const calf = drawn("skin-boots+calf");
	const shortSleeves = drawn("garment-shirt");
	const torsoShirt = drawn("garment-shirt@tunic");
	const openCuffs = drawn("garment-tunic@gloves");
	const hair = drawn("hair-crop");
	const scalp = drawn("skin");
	const bareFace = drawn("skin-head");
	const face = drawn("head-face-c");
	const visible = (nodes: TransformNode[]) =>
		nodes.map((node) => node.isEnabled());

	try {
		const outfit = outfitNodes(root);
		for (const [worn, expected] of [
			[[], [true, true, true, true]],
			[["boots"], [true, true, false, false]],
			[["trousers"], [true, false, false, true]],
			[
				["boots", "trousers"],
				[false, false, false, false],
			],
			// A generated trousers variant covers the legs like the original.
			[["trousers-breeches"], [true, false, false, true]],
			[["trousers-long"], [true, false, false, true]],
			[
				["boots", "trousers-breeches"],
				[false, false, false, false],
			],
			// A generated boot covers the bare foot; its shaft clears the leg skin, which stays.
			[["boots-laced"], [true, true, true, false]],
			[
				["boots-riding", "trousers"],
				[true, false, false, false],
			],
		] as const) {
			wear(outfit, new Set<string>(worn));
			expect(visible(skinNodes.slice(0, 4)), worn.join(",")).toEqual(expected);
		}
		// The calf under a tall boot: hidden by the original and both generated boots, whose shafts reach it.
		for (const [boots, shown] of [
			["boots", false],
			["boots-riding", false],
			["boots-laced", false],
		] as const) {
			wear(outfit, new Set([boots]));
			expect(calf.isEnabled(), boots).toBe(shown);
		}

		for (const tunic of [false, true]) {
			for (const shirt of [false, true]) {
				for (const gloves of [false, true]) {
					const worn = new Set([
						...(tunic ? ["tunic"] : []),
						...(shirt ? ["shirt"] : []),
						...(gloves ? ["gloves"] : []),
					]);
					wear(outfit, worn);
					expect(visible(skinNodes.slice(4))).toEqual([
						!tunic && !shirt,
						!shirt,
						!gloves,
					]);
					expect(visible([shortSleeves, torsoShirt, openCuffs])).toEqual([
						shirt,
						shirt && !tunic,
						tunic && !gloves,
					]);
				}
			}
		}

		for (const covering of [undefined, "hood", "helmet"]) {
			for (const style of [undefined, "crop"]) {
				const worn = new Set(covering ? [covering] : []);
				wear(outfit, worn, undefined, style);
				expect(visible([scalp, bareFace, face, hair])).toEqual([
					true,
					true,
					false,
					style !== undefined && covering === undefined,
				]);
				wear(outfit, worn, "face-c", style);
				expect(visible([scalp, bareFace, face])).toEqual([true, false, true]);
			}
		}
	} finally {
		scene.getEngine().dispose();
	}
});

test.each(["man", "woman"])(
	"keeps the %s knee and bare calf in the exported panels",
	(body) => {
		const file = openSync(
			new URL(`../../assets/ford/${body}-average-outfit.glb`, import.meta.url),
			"r",
		);
		try {
			const header = Buffer.alloc(20);
			readSync(file, header);
			const data = Buffer.alloc(header.readUInt32LE(12));
			readSync(file, data);
			const { nodes, meshes, accessors } = JSON.parse(data.toString()) as {
				nodes: { name: string; mesh?: number }[];
				meshes: { primitives: { attributes: { POSITION: number } }[] }[];
				accessors: { min: number[]; max: number[] }[];
			};
			const bounds = (name: string) => {
				const mesh = nodes.find((node) => node.name === name)?.mesh;
				const primitives =
					mesh === undefined ? [] : (meshes[mesh]?.primitives ?? []);
				const positions = primitives.map(
					({ attributes }) => accessors[attributes.POSITION],
				);
				return {
					min: Math.min(...positions.map((entry) => entry?.min[1] ?? Infinity)),
					max: Math.max(
						...positions.map((entry) => entry?.max[1] ?? -Infinity),
					),
				};
			};
			const cuff = bounds("garment-boots").max;
			expect(bounds("skin-trousers").min).toBeLessThan(cuff + 0.06);
			expect(bounds("skin-boots+calf").max).toBeGreaterThan(cuff - 0.09);
			expect(bounds("skin-boots+trousers").max).toBeLessThanOrEqual(cuff);
			expect(bounds("skin-boots+trousers").min).toBeGreaterThanOrEqual(
				bounds("garment-trousers").min,
			);
		} finally {
			closeSync(file);
		}
	},
);

test("stands any boots, the figure's own or a generated variant, on the boot sole", () => {
	expect(wearsBoots(new Set(["tunic", "boots"]))).toBe(true);
	expect(wearsBoots(new Set(["boots-riding"]))).toBe(true);
	expect(wearsBoots(new Set(["tunic", "trousers"]))).toBe(false);
});
