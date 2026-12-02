import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { CreateCapsule } from "@babylonjs/core/Meshes/Builders/capsuleBuilder.js";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";

export type FordPawn = "company" | "villager" | "raider" | "wolf";

export function fordPawnShapes(scene: Scene) {
	function material(name: string, tint: string, lit = true) {
		const surface = new StandardMaterial(name, scene);
		surface.diffuseColor = Color3.FromHexString(tint);
		surface.specularColor.set(0, 0, 0);
		if (!lit) {
			surface.disableLighting = true;
			surface.emissiveColor.copyFrom(surface.diffuseColor);
		}
		return surface;
	}

	const clothes = material("clothes", "#534843");
	const fur = material("wolf-fur", "#726c64");
	const mane = material("wolf-mane", "#49433f");
	const skin = material("head", "#ac876c");
	const colors = {
		company: material("company-band", "#75d7ae", false),
		villager: material("hamlet-band", "#f0d998", false),
		raider: material("raider-band", "#e79a5a", false),
	};
	const bandInk = material("band-pattern", "#382c26", false);

	function shape(kind: FordPawn, parent: TransformNode) {
		function box(
			name: string,
			w: number,
			h: number,
			d: number,
			x: number,
			y: number,
			z: number,
			surface: StandardMaterial,
		) {
			const mesh = CreateBox(name, { width: w, height: h, depth: d }, scene);
			mesh.parent = parent;
			mesh.position.set(x, y, z);
			mesh.material = surface;
			return mesh;
		}

		function round(
			name: string,
			height: number,
			diameter: number,
			y: number,
			surface: StandardMaterial,
			top = diameter,
		) {
			const mesh = CreateCylinder(
				name,
				{
					height,
					diameterBottom: diameter,
					diameterTop: top,
					tessellation: 8,
				},
				scene,
			);
			mesh.parent = parent;
			mesh.position.y = y;
			mesh.material = surface;
			return mesh;
		}

		if (kind === "wolf") {
			box("wolf-body", 0.53, 0.46, 1.15, 0, 0.64, -0.07, fur);
			box("wolf-shoulders", 0.63, 0.54, 0.58, 0, 0.76, 0.23, mane);
			box("wolf-head", 0.4, 0.36, 0.42, 0, 0.86, 0.63, fur);
			box("wolf-muzzle", 0.26, 0.19, 0.35, 0, 0.78, 0.9, mane);
			box("wolf-tail", 0.15, 0.15, 0.62, 0, 0.52, -0.86, mane).rotation.x =
				-0.43;
			for (const x of [-0.19, 0.19]) {
				box(
					"wolf-ear",
					0.13,
					0.29,
					0.13,
					x * 0.75,
					1.09,
					0.57,
					mane,
				).rotation.z = -x;
				for (const z of [-0.44, 0.32])
					box("wolf-leg", 0.15, 0.55, 0.17, x, 0.28, z, fur);
			}
			return;
		}

		const coat = CreateCapsule(
			"coat",
			{
				height: 1.5,
				radius: 0.32,
				tessellation: 8,
				subdivisions: 1,
				capSubdivisions: 4,
			},
			scene,
		);
		coat.parent = parent;
		coat.position.y = 0.76;
		coat.material = clothes;
		round("head", 0.32, 0.33, 1.53, skin);
		if (kind === "villager") round("wide-hat", 0.16, 0.82, 1.73, clothes, 0.38);
		if (kind === "raider") {
			round("hood", 0.45, 0.47, 1.65, clothes, 0);
			box("spear", 0.083, 2.45, 0.083, 0.5, 1.19, 0.08, bandInk).rotation.z =
				-0.17;
		}

		round("faction-band", 0.43, 0.72, 1.02, colors[kind]);
		const stripes =
			kind === "company" ? [-0.1, 0.1] : kind === "villager" ? [0] : [];
		for (const y of stripes)
			round("band-stripe", 0.052, 0.73, 1.02 + y, bandInk);
		if (kind === "raider") {
			for (let face = 0; face < 8; face++) {
				const angle = ((face + 0.5) * Math.PI) / 4;
				box(
					"band-mark",
					0.13,
					0.3,
					0.026,
					0.337 * Math.cos(angle),
					1.02,
					0.337 * Math.sin(angle),
					bandInk,
				).rotation.y = Math.PI / 2 - angle;
			}
		}
	}

	return { material, shape };
}
