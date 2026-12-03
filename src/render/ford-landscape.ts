import { PointLight } from "@babylonjs/core/Lights/pointLight.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { benchOff } from "./bench-off";
import { resources } from "./bench-resources";
import { buildFordDressing } from "./ford-dressing";
import { buildFordFlora, placeFlora } from "./ford-flora";
import { buildFordGround, groundNoise } from "./ford-ground";
import { fordLight } from "./ford-light";
import { fordMaterial } from "./ford-pawns";

export type FordLandscape = {
	side: number;
	ferry: { x: number; y: number };
	crossing: number;
	riverCenter(z: number): number;
	landmarks: readonly { x: number; z: number; kind: string }[];
};

export async function buildFordLandscape(scene: Scene, field: FordLandscape) {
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
	const { x: ferryX, y: ferryZ } = field.ferry;
	const sites = field.landmarks;
	const clamp = (value: number) => Math.max(0, Math.min(1, value));
	// Trodden earth: the landing clearing, the road through the ford, the sites people use.
	const trodden = (x: number, z: number) => {
		let t = clamp(1 - Math.hypot(x - ferryX, z - ferryZ) / 9);
		const road = Math.abs(z - field.crossing + 1.2 * Math.sin(x / 13));
		if (Math.abs(x - field.riverCenter(z)) < 60)
			t = Math.max(t, clamp(1.3 - road / 1.8));
		for (const site of sites)
			t = Math.max(
				t,
				clamp(
					1.15 -
						Math.hypot(x - site.x, z - site.z) /
							(site.kind === "village" ? 16 : 11),
				),
			);
		const bare = clamp((groundNoise(x, z, 14, 5) - 0.68) / 0.12) * 0.7;
		return Math.max(t, bare);
	};
	const mix = (x: number, z: number): [number, number, number] => {
		const bed = clamp((5.6 - distance(x, z)) / 1.4);
		const earth = trodden(x, z) * (1 - bed);
		return [Math.max(0, 1 - bed - earth), earth, bed];
	};
	buildFordGround(scene, field.side, height, mix);
	const flora = benchOff("flora")
		? Promise.resolve()
		: buildFordFlora(scene, {
				side: field.side,
				height,
				mix,
				river: distance,
				occupied: (x, z) =>
					Math.hypot(x - ferryX, z - ferryZ) < 8 ||
					(Math.abs(z - field.crossing) < 3 && distance(x, z) < 60) ||
					sites.some(
						(site) =>
							Math.hypot(x - site.x, z - site.z) <
							(site.kind === "village" ? 15 : 10),
					),
				centre: { x: field.riverCenter(field.crossing), z: field.crossing },
			});

	const material = (name: string, tint: string) => {
		const surface = new StandardMaterial(name, scene);
		surface.diffuseColor = Color3.FromHexString(tint);
		surface.specularColor.set(0, 0, 0);
		return surface;
	};
	// Clear, slightly green water: the pebbled bed shows through, the sky glints on top.
	const riverMaterial = material("river", "#5d8a84");
	riverMaterial.emissiveColor.set(0.05, 0.09, 0.09);
	riverMaterial.alpha = 0.72;
	riverMaterial.specularColor.set(0.6, 0.6, 0.55);
	riverMaterial.specularPower = 96;
	riverMaterial.backFaceCulling = false;
	const glint = scene.environmentTexture?.clone();
	if (glint) {
		glint.level = 0.35;
		riverMaterial.reflectionTexture = glint;
	}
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
	const shallows = material("shallow", "#6f948c");
	shallows.alpha = 0.45;
	shallows.backFaceCulling = false;
	shallow.material = shallows;
	shallow.isPickable = false;
	const { cart, campfires, modelCount } = await buildFordDressing(
		scene,
		field,
		height,
	);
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
	// Stepping stones across the shallows: real river boulders, set low in the water.
	const stones: {
		x: number;
		y: number;
		z: number;
		size: [number, number, number];
		yaw: number;
	}[] = [];
	for (let col = -4; col <= 4; col += 1.4) {
		for (let row = -3; row <= 3; row += 1.5) {
			const z = field.crossing + row + 0.3 * Math.sin(col * 3);
			const x = field.riverCenter(z) + col + 0.35 * Math.sin(row * 2 + col);
			const r = Math.abs(Math.sin(col * 12.9 + row * 78.2));
			stones.push({
				x,
				y: Math.max(height(x, z), -0.6) - 0.25,
				z,
				size: [0.75 + 0.4 * r, 0.45 + 0.15 * r, 0.7 + 0.35 * r],
				yaw: r * 6.28,
			});
		}
	}
	// What the company dragged off the wreck: crates, a barrel, a bucket, a basket, a lantern, by a stone hearth.
	const at = (dx: number, dz: number, yaw: number, scale = 1, lift = 0) => {
		const x = ferryX + dx;
		const z = ferryZ + dz;
		return {
			x,
			y: height(x, z) + lift,
			z,
			size: [scale, scale, scale] as [number, number, number],
			yaw,
		};
	};
	const salvage: [string, ReturnType<typeof at>[]][] = [
		["stone_fire_pit", [at(0, -2, 0.4, 1, -0.05)]],
		["wooden_crate_01", [at(2.4, 0.9, 0.35), at(2.6, 0.7, 1.9, 1, 0.35)]],
		["wooden_crate_02", [at(3.4, -0.6, -0.5)]],
		["wine_barrel_01", [at(1.4, 2.1, 0.2), at(0.6, 2.5, 1.1)]],
		["wooden_bucket_01", [at(-1.3, -0.9, 0.8)]],
		["wicker_basket_01", [at(1.8, 0.2, 2.2, 1.3)]],
		["wooden_lantern_01", [at(2.5, 0.8, 0.3, 1, 0.7)]],
		["rusted_wheel_rim_01", [at(-3.2, 3.6, 0.9, 2.2)]],
	];
	await Promise.all([
		flora,
		placeFlora(scene, "boulder_01", stones),
		...salvage.map(([id, spots]) => placeFlora(scene, id, spots)),
	]);
	return {
		modelCount,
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
