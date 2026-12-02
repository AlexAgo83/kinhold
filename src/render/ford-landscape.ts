import { PointLight } from "@babylonjs/core/Lights/pointLight.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { lightScene } from "./bench-light";
import { resources } from "./bench-resources";
import { createTerrain } from "./terrain";

export type FordLandscape = {
	side: number;
	ferry: { x: number; y: number };
	crossing: number;
	riverCenter(z: number): number;
	landmarks: readonly { x: number; z: number; kind: string }[];
};

export function buildFordLandscape(scene: Scene, field: FordLandscape) {
	const { sun, ambient } = lightScene(scene, 335);
	const distance = (x: number, z: number) => Math.abs(x - field.riverCenter(z));
	const height = (x: number, z: number) => {
		const bank = distance(x, z);
		return (
			Math.min(1, bank / 35) *
				(5 + 6 * Math.sin(x / 67 + z / 91) ** 2 + 3 * Math.cos(z / 42)) -
			1.15 * Math.max(0, 1 - bank / 6)
		);
	};
	const bankTint = Color3.FromHexString("#a7a37d");
	const stream = createTerrain(scene, 42, 3, 220, field.side, height, {
		tintAt: (x, z) => (distance(x, z) < 6 ? bankTint : undefined),
		plantAt: (x, z) => distance(x, z) > 5.5,
		grassAnchor: { x: field.riverCenter(field.crossing), z: field.crossing },
		grassScale: 0.32,
		nearSegments: 48,
	});
	stream(field.side / 2, field.side / 2, 0, 0);

	const material = (name: string, tint: string) => {
		const surface = new StandardMaterial(name, scene);
		surface.diffuseColor = Color3.FromHexString(tint);
		surface.specularColor.set(0, 0, 0);
		return surface;
	};
	const riverMaterial = material("river", "#5a8e97");
	riverMaterial.emissiveColor.set(0.055, 0.12, 0.14);
	riverMaterial.backFaceCulling = false;
	const river = new Mesh("river", scene);
	const water = new VertexData();
	const positions: number[] = [];
	const indices: number[] = [];
	for (let z = 0; z <= field.side; z += 2) {
		const x = field.riverCenter(z);
		const width = 4.7 - 1.5 * Math.exp(-((z - field.crossing) ** 2) / 22);
		const y = -0.22;
		positions.push(x - width, y, z, x + width, y, z);
		const i = positions.length / 3 - 2;
		if (i) indices.push(i - 2, i, i - 1, i - 1, i, i + 1);
	}
	water.positions = positions;
	water.indices = indices;
	water.normals = [];
	VertexData.ComputeNormals(positions, indices, water.normals);
	water.applyToMesh(river);
	river.material = riverMaterial;

	const stone = material("stone", "#817d71");
	const wood = material("wood", "#755648");
	const { x: ferryX, y: ferryZ } = field.ferry;
	const timber = (
		name: string,
		x: number,
		z: number,
		width: number,
		depth: number,
	) => {
		const mesh = CreateBox(name, { width, depth, height: 0.55 }, scene);
		mesh.position.set(x, height(x, z) + 0.27, z);
		mesh.material = wood;
		return mesh;
	};
	const hull = timber("ferry-wreck", ferryX + 4, ferryZ + 4, 2.4, 4.5);
	hull.rotation.y = Math.PI / 3;
	hull.rotation.z = Math.PI / 6;
	const cart = timber("cart", ferryX - 2, ferryZ + 1, 1.4, 2.2);
	cart.position.y += 0.45;
	for (const offset of [-0.8, 0.8]) {
		const wheel = CreateCylinder(
			"cart-wheel",
			{ height: 0.15, diameter: 1, tessellation: 8 },
			scene,
		);
		wheel.rotation.z = Math.PI / 2;
		wheel.parent = cart;
		wheel.position.set(offset, -0.2, 0);
		wheel.material = wood;
	}
	const fire = CreateCylinder(
		"ferry-fire",
		{ height: 0.8, diameterBottom: 0.9, diameterTop: 0, tessellation: 5 },
		scene,
	);
	fire.position.set(ferryX, height(ferryX, ferryZ - 2) + 0.4, ferryZ - 2);
	const ember = material("ember", "#e3843b");
	ember.emissiveColor.set(0.65, 0.22, 0.04);
	fire.material = ember;
	fire.setEnabled(false);
	for (let i = 0; i < 6; i++) {
		const angle = (i * Math.PI) / 3;
		const x = ferryX + 0.53 * Math.cos(angle);
		const z = ferryZ - 2 + 0.53 * Math.sin(angle);
		const rock = CreateBox(
			"hearth-stone",
			{ width: 0.31, height: 0.29, depth: 0.32 },
			scene,
		);
		rock.position.set(x, height(x, z) + 0.14, z);
		rock.material = stone;
	}
	const glow = new PointLight(
		"ferry-glow",
		new Vector3(ferryX, fire.position.y + 0.6, ferryZ - 2),
		scene,
	);
	glow.diffuse.set(1, 0.56, 0.25);
	glow.intensity = 0.7;
	glow.range = 9;
	glow.setEnabled(false);
	const canvas = material("tent-canvas", "#a57b57");
	const iron = material("cart-iron", "#3f3c38");
	for (const wheel of cart.getChildMeshes()) wheel.material = iron;
	for (const x of [-0.62, 0.62]) {
		const rail = CreateBox(
			"cart-side",
			{ width: 0.14, height: 0.45, depth: 2.3 },
			scene,
		);
		rail.parent = cart;
		rail.position.set(x, 0.43, 0);
		rail.material = wood;
	}
	const shafts = timber("cart-shafts", ferryX, ferryZ, 0.65, 1.4);
	shafts.parent = cart;
	shafts.position.set(0, -0.07, 1.6);

	function structure(
		name: string,
		x: number,
		z: number,
		width: number,
		depth: number,
		tall: number,
		surface: StandardMaterial,
		lift = 0,
	) {
		const mesh = CreateBox(name, { width, depth, height: tall }, scene);
		mesh.position.set(x, height(x, z) + tall / 2 + lift, z);
		mesh.material = surface;
		return mesh;
	}

	for (const { x, z, kind } of field.landmarks) {
		if (kind === "post") {
			for (const dx of [-3.1, 3.1]) {
				structure("gate-post", x + dx, z, 0.9, 1.1, 4.8, wood);
				structure("gate-brace", x + dx, z - 1, 0.5, 0.6, 3, wood).rotation.x =
					0.6;
			}
			structure("gate-lintel", x, z, 7.5, 1, 0.68, wood, 4.1);
			structure("toll-marks", x, z - 0.55, 1.6, 0.28, 0.85, stone, 3.8);
		} else if (kind === "ruin") {
			const fragments = [
				[-3, 0, 0.85, 6, 3.3],
				[0, -3, 5.2, 0.85, 2.1],
				[2.4, -3, 1.05, 0.85, 3.6],
				[3, 1.5, 0.85, 3.3, 1.5],
				[-2, 3, 2, 0.85, 1.25],
				[0, 1, 0.8, 1.9, 0.55],
			] as const;
			for (const [dx, dz, w, d, h] of fragments)
				structure("broken-wall", x + dx, z + dz, w, d, h, stone);
		} else {
			const village = kind === "village";
			for (let i = 0; i < (village ? 5 : 3); i++) {
				const px = x + (i % 3) * 7;
				const pz = z + Math.floor(i / 3) * 9;
				if (village) structure("hut", px, pz, 4.1, 4.4, 3, wood);
				const roof = CreateCylinder(
					village ? "hut-roof" : "tent",
					{
						height: village ? 2 : 3.5,
						diameterBottom: village ? 7 : 6,
						diameterTop: 0,
						tessellation: 4,
					},
					scene,
				);
				roof.position.set(px, height(px, pz) + (village ? 4 : 1.75), pz);
				roof.rotation.y = Math.PI / 4;
				roof.material = village ? stone : canvas;
			}
		}
	}
	for (let x = -4; x <= 4; x += 2) {
		for (const offset of [-3, 0, 3]) {
			const z = field.crossing + offset;
			const slab = CreateBox(
				"ford",
				{ width: 1.82 + 0.14 * Math.cos(offset + x), depth: 2.6, height: 0.23 },
				scene,
			);
			slab.position.set(field.riverCenter(z) + x, -0.17, z);
			slab.rotation.y = Math.sin(offset * 2 + x) * 0.12;
			slab.material = stone;
		}
	}
	return {
		followCart(leader: { x: number; y: number }) {
			const nearFerry = Math.hypot(leader.x - ferryX, leader.y - ferryZ) < 7;
			const x = nearFerry ? ferryX - 2 : leader.x - 2;
			const z = nearFerry ? ferryZ + 1 : leader.y + 1;
			cart.position.set(x, height(x, z) + 0.72, z);
		},
		light(lit: boolean, hour: number) {
			fire.setEnabled(lit);
			glow.setEnabled(lit);
			const daylight = hour >= 6 && hour < 18;
			const twilight = hour === 0 || hour === 5 || hour === 18;
			sun.intensity = daylight ? 1.5 : twilight ? 0.78 : 0.23;
			ambient.intensity = daylight ? 0.85 : twilight ? 0.64 : 0.46;
		},
		ground: (name: string) => name === resources.ground,
		height: (x: number, z: number) =>
			Math.abs(z - field.crossing) <= 4 && distance(x, z) < 5
				? Math.max(0, height(x, z))
				: height(x, z),
	};
}
