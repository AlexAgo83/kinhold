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
import { fertilityGrid } from "./flora-fertility";
import { baseFootprint, seatPlant } from "./ford-flora-seat";
import { fordPlants } from "./ford-plants";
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
	/** Grows only within this many metres of a river's line: the site's river or the dressing's. */
	water?: number;
	/** Stays at least this many metres from a river's line, past the channel floor where the water stands. */
	bank?: number;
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
			(material as Material & { alphaCutOff?: number }).alphaCutOff = isSpecies(
				plantKind(id),
			)
				? 0.3
				: 0.42;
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
	const { river, occupied, centre } = site;
	const plants = fordPlants(site);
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
		// One fertility field for all the plants of the chunk (flora-fertility.ts): read the ground on a 4 m grid.
		const fertile = fertilityGrid(x0, z0, chunk, 4, (x, z) => {
			const here = site.height(x, z);
			const slope =
				Math.hypot(
					site.height(x + 6, z) - site.height(x - 6, z),
					site.height(x, z + 6) - site.height(x, z - 6),
				) / 12;
			const ring =
				(site.height(x + 40, z) +
					site.height(x - 40, z) +
					site.height(x, z + 40) +
					site.height(x, z - 40)) /
				4;
			return {
				river: Math.min(
					site.river(x, z),
					site.dressing?.riverDistance(x, z) ?? Number.POSITIVE_INFINITY,
				),
				slope,
				crest: here - ring,
				meadow: site.mix(x, z)[0],
			};
		});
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
			// The base vegetation (grass, flowers, weeds, shrubs of the meadow) grows a quarter as thick as it did (M-2307: halved, then halved again on the operator's screen).
			const basePlant = !plant.tree && !isSpecies(plantKind(plant.id));
			const density =
				(plant.ground ? plant.density * 0.125 : plant.density) *
				(basePlant ? 0.25 : 1) *
				finishScale("vegetation");
			const perChunk = density * chunk * chunk;
			const tries =
				Math.floor(perChunk) +
				(seeded(col, row, p * 7 + 1) < perChunk % 1 ? 1 : 0);
			// Generated ground plants a kind thinner or thicker than the meadow: thinner by dropping some
			// of the usual candidates, thicker by drawing extra ones. The weight is 1 over the baked square,
			// where nothing changes: the extra candidates there are never drawn.
			const kind = plantKind(plant.id);
			// Lanternfell's snow shrinks its pines (sub-biome.ts): one size for the chunk, read at its middle.
			const grown =
				site.dressing?.size(kind, x0 + chunk / 2, z0 + chunk / 2) ?? 1;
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
					plant.bank !== undefined &&
					(river(x, z) < plant.bank ||
						(site.dressing?.riverDistance(x, z) ?? Number.POSITIVE_INFINITY) <
							plant.bank)
				)
					continue;
				if (
					plant.water !== undefined &&
					river(x, z) > plant.water &&
					(site.dressing?.riverDistance(x, z) ?? Number.POSITIVE_INFINITY) >
						plant.water
				)
					continue;
				if (
					seeded(col * 7 + i, row * 11 + i, p * 19 + 4) >
					plant.where(x, z) *
						keepChance(i, tries, weight, peak) *
						(plant.tree
							? 0.55 + 0.45 * fertile(x, z)
							: 0.04 + 0.96 * fertile(x, z))
				)
					continue;
				const r = seeded(i, col * 31 + row, p * 23 + 5);
				const size =
					(plant.scale[0] + (plant.scale[1] - plant.scale[0]) * r) * grown;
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
