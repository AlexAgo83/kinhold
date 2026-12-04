import { PointLight } from "@babylonjs/core/Lights/pointLight.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { lightScene } from "./bench-light";
import { resources } from "./bench-resources";
import { buildFerryDressing } from "./ferry-dressing";
import type { FordLandscape } from "./ford-landscape";
import { fordMaterial } from "./ford-pawns";
import { createTerrain } from "./terrain";

export async function buildFerryLandscape(scene: Scene, field: FordLandscape) {
	const daylight = fordLight(scene);
	const distance = (x: number, z: number) => Math.abs(x - field.riverCenter(z));
	const height = (x: number, z: number) => {
		const bank = distance(x, z);
		return (
			Math.min(1, bank / 35) *
				(5 + 6 * Math.sin(x / 67 + z / 91) ** 2 + 3 * Math.cos(z / 42)) -
			(Math.abs(z - field.crossing) <= 4 ? 0.24 : 1.15) *
				Math.max(0, 1 - bank / 6)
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
	let groundDrawn = false;
	for (const mesh of scene.getMeshesById(resources.ground)) {
		if (mesh instanceof Mesh) {
			mesh.onAfterRenderObservable.addOnce(() => {
				groundDrawn = true;
			});
		}
	}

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

	// A contrasting shallow ribbon lets the stepping stones read across the river.
	const shallow = new Mesh("ford-water", scene);
	const ribbon = new VertexData();
	ribbon.positions = [];
	ribbon.indices = [];
	for (let i = 0; i <= 8; i++) {
		const z = field.crossing + i - 4;
		const x = field.riverCenter(z);
		const reach = 3.23 + Math.abs(i - 4) * 0.1;
		ribbon.positions.push(x - reach, -0.205, z, x + reach, -0.205, z);
		if (i)
			ribbon.indices.push(
				i * 2 - 2,
				i * 2,
				i * 2 - 1,
				i * 2 - 1,
				i * 2,
				i * 2 + 1,
			);
	}
	ribbon.normals = [];
	VertexData.ComputeNormals(ribbon.positions, ribbon.indices, ribbon.normals);
	ribbon.applyToMesh(shallow);
	const shallows = material("shallow", "#8db7ae");
	shallows.emissiveColor.set(0.08, 0.13, 0.13);
	shallows.backFaceCulling = false;
	shallow.material = shallows;
	shallow.isPickable = false;
	const { cart, campfires, modelCount } = await buildFerryDressing(
		scene,
		field,
		height,
	);
	const { x: ferryX, y: ferryZ } = field.ferry;
	const ember = fordMaterial(scene, "ember", "#e3843b", false);
	const flame = (name: string, x: number, ground: number, z: number) => {
		const mesh = CreateCylinder(
			name,
			{ height: 0.62, diameterBottom: 0.6, diameterTop: 0, tessellation: 5 },
			scene,
		);
		mesh.position.set(x, ground + 0.36, z);
		mesh.material = ember;
		mesh.isPickable = false;
		return mesh;
	};
	const fire = flame(
		"ferry-fire",
		ferryX,
		height(ferryX, ferryZ - 2),
		ferryZ - 2,
	);
	fire.setEnabled(false);
	for (const { x, y, z } of campfires) flame("camp-fire", x, y, z);
	const glow = new PointLight(
		"ferry-glow",
		new Vector3(ferryX, fire.position.y + 0.6, ferryZ - 2),
		scene,
	);
	glow.diffuse.set(1, 0.56, 0.25);
	glow.intensity = 0.7;
	glow.range = 9;
	glow.setEnabled(false);
	return {
		modelCount,
		groundDrawn: () => groundDrawn,
		followCart(leader: { x: number; y: number }) {
			const nearFerry = Math.hypot(leader.x - ferryX, leader.y - ferryZ) < 7;
			const x = nearFerry ? ferryX - 2 : leader.x - 2;
			const z = nearFerry ? ferryZ + 5.2 : leader.y + 2.7;
			cart.position.set(x, height(x, z), z);
		},
		light(lit: boolean, hour: number) {
			fire.setEnabled(lit);
			glow.setEnabled(lit);
			daylight(hour);
		},
		ground: (name: string) => name === resources.ground,
		height: (x: number, z: number) =>
			Math.abs(z - field.crossing) <= 4 && distance(x, z) < 5
				? Math.max(0, height(x, z))
				: height(x, z),
	};
}

function fordLight(scene: Scene) {
	const { sun, ambient } = lightScene(scene, 335);
	return (hour: number) => {
		const daylight = hour >= 6 && hour < 18;
		const twilight = hour === 0 || hour === 5 || hour === 18;
		sun.intensity = daylight ? 1.5 : twilight ? 0.78 : 0.23;
		ambient.intensity = daylight ? 0.85 : twilight ? 0.64 : 0.46;
		sun.direction.set(
			hour === 18 ? 0.55 : -0.55,
			daylight ? -0.8 : -0.42,
			0.28,
		);
	};
}
