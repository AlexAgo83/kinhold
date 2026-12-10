import { PointLight } from "@babylonjs/core/Lights/pointLight.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { MapPoint } from "../sim/point";
import { daylightAt } from "./ford-light";

const embers = new Color3(1, 0.42, 0.12);

/**
 * The company's campfire: a few crossed logs and a flame, with a warm light that comes up as the day goes. A spent
 * fire leaves its logs, dark; no fire shows nothing.
 */
export function campfire(
	scene: Scene,
	height: (x: number, z: number) => number,
) {
	const root = new TransformNode("Campfire", scene);
	const wood = new StandardMaterial("Campfire wood", scene);
	wood.diffuseColor = new Color3(0.28, 0.18, 0.1);
	wood.specularColor = Color3.Black();
	for (const turn of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
		const log = CreateBox(
			"Campfire log",
			{ width: 0.7, height: 0.1, depth: 0.1 },
			scene,
		);
		log.material = wood;
		log.rotation.y = turn;
		log.position.y = 0.05;
		log.parent = root;
	}
	const fire = new StandardMaterial("Campfire flame", scene);
	fire.emissiveColor = embers;
	fire.diffuseColor = Color3.Black();
	fire.disableLighting = true;
	const flame = CreateIcoSphere(
		"Campfire flame",
		{ radius: 0.2, subdivisions: 1 },
		scene,
	);
	flame.material = fire;
	flame.scaling.y = 1.8;
	flame.position.y = 0.3;
	flame.parent = root;
	const glow = new PointLight("Campfire light", new Vector3(0, 0.6, 0), scene);
	glow.diffuse = embers;
	glow.specular = Color3.Black();
	glow.range = 9;
	glow.parent = root;
	root.setEnabled(false);
	return (at: MapPoint | undefined, lit: boolean, hour: number) => {
		root.setEnabled(at !== undefined);
		if (!at) return;
		root.position.set(at.x, height(at.x, at.y), at.y);
		flame.setEnabled(lit);
		// Brightest at night; by day it barely shows against the sun.
		// The sky runs from 0.35 at night to 1 by day.
		const night = (1 - daylightAt(hour).sky) / 0.65;
		glow.intensity = lit ? 0.3 + 1.7 * night : 0;
	};
}
