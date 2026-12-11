import { loadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader.js";
import { Material } from "@babylonjs/core/Materials/material.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import {
	Matrix,
	Quaternion,
	Vector3,
} from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { BiomeLooks } from "../sim/world/biome-look";
import type { Dressing } from "../sim/world/dressing";
import { finishScale } from "./bench-off";
import {
	extraCandidates,
	isSpecies,
	keepChance,
	plantKind,
} from "./dressing-tries";
import { sways, swayWithWind } from "./flora-sway";
// Registers the glTF loader the plant models need, whichever scene builds the flora.
import "./model-assets";
import { biomePlants } from "./biome-plants";
import { baseFootprint, seatPlant } from "./ford-flora-seat";
import { groundNoise } from "./ground-variation";
import { seeded } from "./terrain";

export type Plant = {
	id: string;
	/** Instances per square metre where the plant is fully at home. */
	density: number;
	scale: [number, number];
	/** 0..1 suitability at a point; the plant appears where a random draw is below it. */
	where: (x: number, z: number) => number;
	/** Beyond this distance from the camera the chunk is not drawn. */
	reach: number;
	ground?: boolean;
	sink?: number;
	tilt?: number;
	/** Can use a distant tree impostor. */
	tree?: boolean;
};

export type FloraSite = {
	side: number;
	height: (x: number, z: number) => number;
	/** Meadow, trodden earth and riverbed weights at a point. */
	mix: (x: number, z: number) => [number, number, number];
	/** Distance from the river's centre line. */
	river: (x: number, z: number) => number;
	/** True where buildings, camps or the ford leave no room for plants. */
	occupied: (x: number, z: number) => boolean;
	/** Where the player spends most time: dense planting near, sparse far. */
	centre?: { x: number; z: number };
	/** World coordinate of the west and north boundaries. */
	origin?: number;
	waterClearance?: number;
	/**
	 * How thickly each kind grows at a point, beyond the baked square (the app hands it in: the renderer
	 * cannot import the generator). Without it every point plants like the meadow.
	 */
	dressing?: Dressing;
	/** How each biome tints its plants and rocks (see the simulation's biome look). */
	look?: BiomeLooks;
};

export const floraChunkSize = 32;
const chunk = floraChunkSize;

/** Loads a flora file as hidden, merged source parts with matte, cut-out materials; plants that bend get the wind. */
export async function loadParts(scene: Scene, id: string, flatLight = false) {
	const url = new URL(`../../assets/ford/flora/${id}.glb`, import.meta.url);
	const container = await loadAssetContainerAsync(url.href, scene, {
		pluginExtension: ".glb",
	});
	container.addAllToScene();
	// Thousands of overlapping leaves cannot be depth-sorted: cut them out instead of blending.
	for (const material of container.materials) {
		// Photographed plants and rocks are matte: no metal, no mirror sheen from the sky.
		const pbr = material as Material & {
			metallic?: number;
			roughness?: number;
			metallicTexture?: unknown;
		};
		if ("metallic" in pbr) {
			pbr.metallic = 0;
			pbr.roughness = 1;
			pbr.metallicTexture = null;
		}
		// Ground plants are cut-out cards whatever their file says (grass_bermuda_01 ships as OPAQUE):
		// read the cut-out from the colour texture's alpha.
		if (flatLight) {
			const albedo = (
				material as Material & { albedoTexture?: { hasAlpha: boolean } }
			).albedoTexture;
			if (albedo) albedo.hasAlpha = true;
			(
				material as Material & { useAlphaFromAlbedoTexture?: boolean }
			).useAlphaFromAlbedoTexture = true;
		}
		if (
			flatLight ||
			material.needAlphaBlending() ||
			material.transparencyMode === Material.MATERIAL_ALPHATEST
		) {
			material.transparencyMode = Material.MATERIAL_ALPHATEST;
			(material as Material & { alphaCutOff?: number }).alphaCutOff = 0.42;
			material.backFaceCulling = false;
			// Leaves and blades are seen from both sides: light the back face too, or it renders black.
			(material as Material & { twoSidedLighting?: boolean }).twoSidedLighting =
				true;
		}
	}
	if (sways(id)) swayWithWind(container.materials, flatLight);
	const meshes = container.meshes.filter(
		(mesh): mesh is Mesh => mesh instanceof Mesh && mesh.getTotalVertices() > 0,
	);
	for (const mesh of meshes) {
		mesh.computeWorldMatrix(true);
		mesh.setParent(null);
		mesh.bakeCurrentTransformIntoVertices();
	}
	for (const node of container.transformNodes) node.dispose();
	for (const mesh of container.meshes)
		if (!meshes.includes(mesh as Mesh)) mesh.dispose();
	if (!meshes.length) throw new Error(`Flora model ${id} has no geometry.`);
	// Only merge parts with identical materials, preserving each texture and shading model.
	const groups = new Map<string, Mesh[]>();
	for (const mesh of meshes) {
		const layout = mesh.getVerticesDataKinds().sort().join(",");
		const key = `${mesh.material?.uniqueId ?? 0}:${layout}`;
		const group = groups.get(key) ?? [];
		group.push(mesh);
		groups.set(key, group);
	}
	const parts = [...groups.values()].flatMap((group) => {
		const merged =
			group.length > 1 ? Mesh.MergeMeshes(group, true, true) : null;
		return merged ? [merged] : group;
	});
	for (const part of parts) {
		// Ground cover never casts a shadow (see ford-light): its sources carry the same prefix as its instances.
		part.name = flatLight ? `ground-cover-${id}` : id;
		if (flatLight) {
			// Grass lit from above reads like the meadow instead of dark blades against the sun.
			const count = part.getTotalVertices();
			part.setVerticesData(
				"normal",
				new Float32Array(count * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)),
			);
			const material = part.material as
				| (Material & { albedoColor?: Color3; bumpTexture?: unknown })
				| null;
			if (material?.albedoColor)
				material.albedoColor = Color3.FromHexString("#a9cf6a");
			// The blade's normal map would tilt the flat normals back by each blade's own facing: blades
			// turned away from the sun went black. Flat-lit ground plants keep their flat normals.
			if (material) material.bumpTexture = null;
		}
		part.isVisible = false;
		part.isPickable = false;
	}
	return parts;
}

/** Scatters photographed plants and rocks over the valley in culled, distance-limited chunks. */
export async function prepareFordFlora(scene: Scene, site: FloraSite) {
	const { mix, river, occupied, centre } = site;
	const near = (x: number, z: number, radius: number) =>
		centre
			? Math.max(0, 1 - Math.hypot(x - centre.x, z - centre.z) / radius)
			: 1;
	const meadow = (x: number, z: number) => {
		const [grass, earth, bed] = mix(x, z);
		return grass / (grass + earth + bed || 1);
	};
	const clumps = (
		x: number,
		z: number,
		scale: number,
		seed: number,
		cut: number,
	) => Math.max(0, (groundNoise(x, z, scale, seed) - cut) / (1 - cut));
	const ring = (x: number, z: number) => {
		if (!centre) return 0.35;
		const d = Math.hypot(x - centre.x, z - centre.z);
		return d > 22 && d < 95 ? 1 : 0.35;
	};
	const banks = (x: number, z: number) => {
		const d = river(x, z);
		return d > 5.2 && d < 11 ? 1 - Math.abs(d - 7.5) / 3.5 : 0;
	};
	const plants: Plant[] = [
		{
			id: "grass_medium_02",
			density: 0.9,
			scale: [2, 3.2],
			reach: 75,
			ground: true,
			where: (x, z) => meadow(x, z) * (0.35 + 0.65 * near(x, z, 110)),
		},
		{
			id: "grass_medium_01",
			density: 0.5,
			scale: [1.8, 3],
			reach: 75,
			ground: true,
			where: (x, z) =>
				meadow(x, z) * clumps(x, z, 7, 21, 0.3) * (0.3 + 0.7 * near(x, z, 110)),
		},
		{
			id: "grass_bermuda_01",
			density: 0.6,
			scale: [2.8, 4.2],
			reach: 55,
			ground: true,
			where: (x, z) =>
				(meadow(x, z) * 0.6 +
					0.4 * (1 - meadow(x, z)) * (river(x, z) > 5.5 ? 1 : 0)) *
				near(x, z, 90),
		},
		{
			id: "dandelion_01",
			density: 0.12,
			scale: [1.2, 1.8],
			reach: 50,
			ground: true,
			where: (x, z) => meadow(x, z) * clumps(x, z, 11, 31, 0.55),
		},
		{
			id: "celandine_01",
			density: 0.1,
			scale: [1.3, 2],
			reach: 50,
			ground: true,
			where: (x, z) => meadow(x, z) * clumps(x, z, 9, 32, 0.6),
		},
		{
			id: "nettle_plant",
			density: 0.12,
			scale: [2.4, 3.6],
			reach: 60,
			ground: true,
			where: (x, z) =>
				Math.max(banks(x, z), meadow(x, z) * clumps(x, z, 15, 34, 0.62)),
		},
		{
			id: "weed_plant_02",
			density: 0.08,
			scale: [1.6, 2.6],
			reach: 50,
			ground: true,
			where: (x, z) => (1 - meadow(x, z)) * (river(x, z) > 5 ? 1 : 0) * 0.8,
		},
		{
			id: "fern_02",
			density: 0.05,
			scale: [1.2, 1.9],
			reach: 70,
			ground: true,
			where: (x, z) =>
				banks(x, z) * 0.6 + meadow(x, z) * clumps(x, z, 20, 35, 0.72),
		},
		{
			id: "shrub_03",
			density: 0.03,
			scale: [2, 3],
			reach: 80,
			where: (x, z) => meadow(x, z) * clumps(x, z, 18, 36, 0.6),
		},
		{
			id: "shrub_04",
			density: 0.02,
			scale: [1.6, 2.4],
			reach: 90,
			where: (x, z) => meadow(x, z) * clumps(x, z, 22, 37, 0.62),
		},
		{
			id: "shrub_02",
			density: 0.008,
			scale: [0.8, 1.3],
			reach: 180,
			where: (x, z) => meadow(x, z) * clumps(x, z, 30, 38, 0.58),
		},
		{
			id: "rock_07",
			density: 0.03,
			scale: [1.5, 4],
			reach: 70,
			sink: 0.04,
			tilt: 0.3,
			where: (x, z) => Math.max(banks(x, z), (1 - meadow(x, z)) * 0.5),
		},
		{
			id: "stone_01",
			density: 0.04,
			scale: [2, 6],
			reach: 60,
			sink: 0.02,
			tilt: 0.4,
			where: (x, z) => (1 - meadow(x, z)) * 0.8 + 0.1,
		},
		{
			id: "rock_moss_set_01",
			density: 0.0025,
			scale: [0.7, 1.4],
			reach: 200,
			sink: 0.25,
			where: (x, z) => meadow(x, z) * clumps(x, z, 40, 39, 0.66),
		},
		{
			id: "rock_moss_set_02",
			density: 0.0025,
			scale: [0.7, 1.4],
			reach: 200,
			sink: 0.25,
			where: (x, z) => meadow(x, z) * clumps(x, z, 40, 40, 0.66),
		},
		{
			id: "boulder_01",
			density: 0.002,
			scale: [0.8, 1.8],
			reach: 200,
			sink: 0.2,
			tilt: 0.2,
			where: (x, z) =>
				Math.max(banks(x, z) * 0.6, meadow(x, z) * clumps(x, z, 35, 41, 0.7)),
		},
		{
			id: "tree_stump_01",
			density: 0.0015,
			scale: [0.9, 1.3],
			reach: 150,
			sink: 0.05,
			where: (x, z) => meadow(x, z) * clumps(x, z, 45, 42, 0.6),
		},
		{
			id: "dead_tree_trunk",
			density: 0.0008,
			scale: [0.9, 1.4],
			reach: 150,
			sink: 0.05,
			where: (x, z) => meadow(x, z) * clumps(x, z, 45, 43, 0.62),
		},
		{
			id: "island_tree_01",
			tree: true,
			density: 0.0012,
			scale: [1.6, 2.3],
			reach: 300,
			sink: 0.1,
			where: (x, z) => meadow(x, z) * ring(x, z) * clumps(x, z, 40, 44, 0.45),
		},
		{
			id: "island_tree_02",
			tree: true,
			density: 0.001,
			scale: [1.8, 2.6],
			reach: 300,
			sink: 0.1,
			where: (x, z) => meadow(x, z) * ring(x, z) * clumps(x, z, 40, 45, 0.47),
		},
		{
			id: "tree_small_02",
			tree: true,
			density: 0.001,
			scale: [1.5, 2.2],
			reach: 300,
			sink: 0.1,
			where: (x, z) => meadow(x, z) * ring(x, z) * clumps(x, z, 35, 46, 0.5),
		},
		...biomePlants(clumps),
	];
	const sources = await Promise.all(
		plants.map((plant) => loadParts(scene, plant.id, plant.ground === true)),
	);
	const min = (site.origin ?? 0) + 1;
	const max = (site.origin ?? 0) + site.side - 1;
	const models = plants.map((plant, index) => {
		const parts = sources[index] as Mesh[];
		// The sources stay hidden. Their instances cull using the plant's reach.
		for (const part of parts) part.addLODLevel(plant.reach, null);
		return { plant, parts, base: baseFootprint(parts) };
	});
	function scatter(
		col: number,
		row: number,
		place: (
			parts: Mesh[],
			plant: Plant,
			position: Vector3,
			size: number,
			rotation: Quaternion,
		) => void,
		only?: number,
	) {
		const x0 = col * chunk;
		const z0 = row * chunk;
		let instances = 0;
		const dressed = site.dressing?.at(x0 + chunk / 2, z0 + chunk / 2);
		for (const [p, model] of models.entries()) {
			if (only !== undefined && p !== only) continue;
			const { plant, parts, base } = model;
			// Ground cover concentrates near the play area.
			if (
				plant.ground &&
				centre &&
				Math.hypot(x0 + chunk / 2 - centre.x, z0 + chunk / 2 - centre.z) > 150
			)
				continue;
			const density =
				(plant.ground ? plant.density * 0.125 : plant.density) *
				finishScale("vegetation");
			const perChunk = density * chunk * chunk;
			const tries =
				Math.floor(perChunk) +
				(seeded(col, row, p * 7 + 1) < perChunk % 1 ? 1 : 0);
			// Generated ground plants a kind thinner or thicker than the meadow: thinner by dropping some
			// of the usual candidates, thicker by drawing extra ones. The weight is 1 over the baked square,
			// where nothing changes: the extra candidates there are never drawn.
			const kind = plantKind(plant.id);
			// A biome's own species grows only where a dressing plants it, never on the baked meadow.
			const weight = dressed?.[kind] ?? (isSpecies(kind) ? 0 : 1);
			const peak = site.dressing?.peak[kind] ?? 1;
			const extra = extraCandidates(
				perChunk,
				weight,
				peak,
				seeded(col, row, p * 7 + 6),
			);
			for (let i = 0; i < tries + extra; i++) {
				const x = x0 + seeded(col * 131 + i, row, p * 13 + 2) * chunk;
				const z = z0 + seeded(col, row * 137 + i, p * 17 + 3) * chunk;
				if (x <= min || z <= min || x >= max || z >= max) continue;
				if (occupied(x, z) || river(x, z) < (site.waterClearance ?? 4.6))
					continue;
				if (site.dressing?.blocked(x, z)) continue;
				if (
					seeded(col * 7 + i, row * 11 + i, p * 19 + 4) >
					plant.where(x, z) * keepChance(i, tries, weight, peak)
				)
					continue;
				const r = seeded(i, col * 31 + row, p * 23 + 5);
				const size = plant.scale[0] + (plant.scale[1] - plant.scale[0]) * r;
				const tilt = (plant.tilt ?? 0.08) * (r - 0.5);
				const seat = seatPlant(
					site.height,
					x,
					z,
					base,
					size,
					Quaternion.RotationYawPitchRoll(r * 6283.1, tilt, tilt * 0.7),
					!plant.tree,
				);
				const position = new Vector3(
					x,
					seat.y - (plant.sink ?? 0.02) * size,
					z,
				);
				place(parts, plant, position, size, seat.rotation);
				instances++;
			}
		}
		return instances;
	}
	return {
		models,
		scatter(col: number, row: number) {
			return scatter(col, row, (parts, plant, position, size, rotation) => {
				for (const part of parts) {
					const instance = part.createInstance(
						`${plant.ground ? "ground-cover" : "flora"}-${plant.id}`,
					);
					instance.rotationQuaternion = rotation.clone();
					instance.scaling.setAll(size);
					instance.position.copyFrom(position);
					instance.isPickable = false;
					instance.freezeWorldMatrix();
				}
			});
		},
		matrices(col: number, row: number, model: number, output: number[]) {
			const transform = Matrix.Identity();
			const scale = Vector3.One();
			scatter(
				col,
				row,
				(_parts, _plant, position, size, rotation) => {
					scale.setAll(size);
					Matrix.ComposeToRef(scale, rotation, position, transform);
					output.push(...transform.m);
				},
				model,
			);
		},
	};
}
