import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import "@babylonjs/core/Meshes/thinInstanceMesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { benchOff, finishScale } from "./bench-off";
import { floraPending } from "./flora-pending";
import { type FloraSite, floraChunkSize, prepareFordFlora } from "./ford-flora";
import { type FloraEye, RegionFloraFade } from "./region-flora-fade";
import { patchDistance } from "./region-ground";

const trees = {
	island_tree_01: { size: 5.325, centre: 2.495 },
	island_tree_02: { size: 4.46, centre: 1.686 },
	tree_small_02: { size: 4.812, centre: 2.248 },
	pine_01: { size: 9.292, centre: 4.333 },
	pine_02: { size: 7.833, centre: 3.035 },
	pine_03: { size: 11.233, centre: 5.4 },
	acacia_01: { size: 8.649, centre: 3.027 },
	willow_01: { size: 11.41, centre: 4.916 },
	willow_02: { size: 9.421, centre: 3.882 },
	birch_01: { size: 8.993, centre: 4.311 },
	birch_02: { size: 7.438, centre: 3.555 },
};

function treeCards(scene: Scene, eye: FloraEye) {
	const sources = new Map<string, Mesh[]>();
	return (id: string) => {
		const existing = sources.get(id);
		if (existing) return existing;
		const tree = trees[id as keyof typeof trees];
		const material = new StandardMaterial("tree-impostor", scene);
		new RegionFloraFade(material, eye, 300, floraChunkSize, "far");
		const url = new URL(
			`../../assets/ford/flora/${id}-impostor.png`,
			import.meta.url,
		);
		const image = new Texture(url.href, scene);
		image.hasAlpha = true;
		material.diffuseTexture = image;
		material.useAlphaFromDiffuseTexture = true;
		material.emissiveTexture = image;
		material.useEmissiveAsIllumination = true;
		material.disableLighting = true;
		material.backFaceCulling = false;
		material.transparencyMode = StandardMaterial.MATERIAL_ALPHATEST;
		material.alphaCutOff = 0.35;
		const planes = [0, Math.PI / 2].map((angle) => {
			const plane = CreatePlane("tree-impostor", { size: tree.size }, scene);
			plane.rotation.y = angle;
			plane.position.y = tree.centre;
			plane.bakeCurrentTransformIntoVertices();
			plane.isVisible = false;
			plane.isPickable = false;
			return plane;
		});
		const card = Mesh.MergeMeshes(planes);
		if (!card) throw new Error(`Could not build tree impostor ${id}`);
		card.name = "tree-impostor";
		card.isVisible = false;
		card.isPickable = false;
		card.material = material;
		const parts = [card];
		sources.set(id, parts);
		return parts;
	};
}

type Batch = {
	main: Mesh[];
	cards: Mesh[];
	job?: Generator<"build" | "upload" | "defer">;
};
type Chunk = { x: number; z: number; batches: Map<number, Batch> };

const size = floraChunkSize * 2;
const reach = 300;
const cacheRadius = 390;

function plantReach(plant: {
	reach: number;
	ground?: boolean;
	tree?: boolean;
}) {
	if (plant.tree) return reach;
	if (plant.ground) return plant.reach >= 60 ? 70 : 53;
	return plant.reach >= 150 ? 128 : plant.reach >= 80 ? 87 : 68;
}

export function createRegionFlora(
	scene: Scene,
	site: FloraSite,
	loaded: (x: number, z: number) => boolean,
) {
	const chunks = new Map<string, Chunk>();
	const eye: FloraEye = { x: 0, z: 0, altitude: 0 };
	const cards = treeCards(scene, eye);
	let flora: Awaited<ReturnType<typeof prepareFordFlora>> | undefined;
	let preparing = !benchOff("flora");
	if (!benchOff("flora")) {
		void prepareFordFlora(scene, site)
			.then((value) => {
				for (const { plant, parts } of value.models) {
					for (const material of new Set(parts.map((part) => part.material))) {
						if (material)
							new RegionFloraFade(
								material,
								eye,
								plant.tree ? 100 : plantReach(plant),
								floraChunkSize,
								plant.tree ? "near" : undefined,
							);
					}
				}
				flora = value;
				preparing = false;
			})
			.catch((error: unknown) => {
				preparing = false;
				console.error(error);
			});
	}
	let density = finishScale("vegetation");
	let jobs: Batch[] = [];
	let last: (FloraEye & { revision: number }) | undefined;
	const clear = (id: string, chunk: Chunk) => {
		for (const { main, cards } of chunk.batches.values())
			for (const mesh of [...main, ...cards]) mesh.dispose();
		chunks.delete(id);
	};
	function upload(
		source: Mesh,
		buffer: Float32Array,
		name: string,
		colours?: Float32Array,
	) {
		const mesh = source.clone(name, null, true);
		// Thin-instance attributes belong to the geometry. A separate static buffer serves each chunk.
		mesh.makeGeometryUnique();
		mesh.isVisible = true;
		mesh.isPickable = false;
		mesh.thinInstanceSetBuffer("matrix", buffer, 16, true);
		if (colours) mesh.thinInstanceSetBuffer("color", colours, 4, true);
		mesh.freezeWorldMatrix();
		return mesh;
	}
	function gap(chunk: Chunk) {
		return Math.hypot(
			patchDistance({ x: eye.x, y: eye.z }, chunk.x, chunk.z, size),
			eye.altitude,
		);
	}
	function* build(
		chunk: Chunk,
		batch: Batch,
		model: number,
	): Generator<"build" | "upload" | "defer"> {
		const entry = flora?.models[model];
		if (!flora || !entry) return;
		const { plant, parts } = entry;
		const matrices: number[] = [];
		for (let row = 0; row < 2; row++)
			for (let col = 0; col < 2; col++) {
				flora.matrices(
					chunk.x / floraChunkSize + col,
					chunk.z / floraChunkSize + row,
					model,
					matrices,
				);
				yield "build";
			}
		if (!matrices.length) return;
		const buffer = new Float32Array(matrices);
		// The biome tints a chunk's plants, or its rocks, by one colour read at the chunk's middle.
		let colours: Float32Array | undefined;
		const look = site.look?.at(chunk.x + size / 2, chunk.z + size / 2);
		if (look && look.share > 0) {
			const [r, g, b] = plant.id.startsWith("rock") ? look.rock : look.plant;
			colours = new Float32Array((matrices.length / 16) * 4);
			for (let at = 0; at < colours.length; at += 4)
				colours.set([r, g, b, 1], at);
		}
		// Distant chunks only need cards. The same matrices are used if the camera comes closer.
		if (plant.tree) {
			for (const source of cards(plant.id)) {
				const mesh = upload(source, buffer, source.name, colours);
				mesh.setEnabled(
					gap(chunk) + size * Math.SQRT2 >= 94 && gap(chunk) < 306,
				);
				batch.cards.push(mesh);
				yield "upload";
			}
			while (gap(chunk) >= 122) yield "defer";
		}
		for (const source of parts) {
			const mesh = upload(
				source,
				buffer,
				plant.tree || plant.ground
					? source.name
					: `region-flora-${source.name}`,
				colours,
			);
			mesh.setEnabled(gap(chunk) < (plant.tree ? 106 : plantReach(plant) + 6));
			batch.main.push(mesh);
			yield "upload";
		}
	}

	function plan(revision: number) {
		if (!flora) return;
		last = { ...eye, revision };
		const queued: { batch: Batch; distance: number }[] = [];
		for (const [id, chunk] of chunks) {
			if (
				gap(chunk) >= cacheRadius ||
				!loaded(chunk.x + size / 2, chunk.z + size / 2)
			) {
				clear(id, chunk);
			}
		}
		for (
			let row = Math.floor((eye.z - reach - 18) / size);
			row <= Math.floor((eye.z + reach + 18) / size);
			row++
		) {
			for (
				let col = Math.floor((eye.x - reach - 18) / size);
				col <= Math.floor((eye.x + reach + 18) / size);
				col++
			) {
				const x = col * size;
				const z = row * size;
				if (!loaded(x + size / 2, z + size / 2)) continue;
				const id = `${col}:${row}`;
				const chunk = chunks.get(id) ?? {
					x,
					z,
					batches: new Map<number, Batch>(),
				};
				const distance = gap(chunk);
				if (distance >= reach + 18) continue;
				chunks.set(id, chunk);
				for (const [index, { plant }] of flora.models.entries()) {
					const range = plantReach(plant);
					let batch = chunk.batches.get(index);
					if (!batch && distance < range + 18) {
						batch = { main: [], cards: [] };
						batch.job = build(chunk, batch, index);
						chunk.batches.set(index, batch);
					}
					if (!batch) continue;
					for (const mesh of batch.main)
						mesh.setEnabled(distance < (plant.tree ? 106 : range + 6));
					for (const mesh of batch.cards)
						mesh.setEnabled(
							distance + size * Math.SQRT2 >= 94 && distance < 306,
						);
					if (
						batch.job &&
						distance < range + 18 &&
						(!plant.tree || batch.cards.length === 0 || distance < 122)
					)
						// Give the distant tree line time to fill while nearby ground cover is built.
						queued.push({
							batch,
							distance: plant.tree ? distance / 4 : distance,
						});
				}
			}
		}
		// Cached chunks beyond the current walk are disabled even if still resident.
		for (const chunk of chunks.values()) {
			if (gap(chunk) < reach + 18) continue;
			for (const { main, cards } of chunk.batches.values())
				for (const mesh of [...main, ...cards]) mesh.setEnabled(false);
		}
		jobs = queued
			.sort((a, b) => a.distance - b.distance)
			.map(({ batch }) => batch);
	}

	const dress = (
		x: number,
		y: number,
		z: number,
		ground: number,
		revision: number,
		deadline: number,
	) => {
		if (!flora) return;
		Object.assign(eye, { x, z, altitude: y - ground });
		const scale = finishScale("vegetation");
		if (density !== scale) {
			density = scale;
			for (const [id, chunk] of chunks) clear(id, chunk);
			last = undefined;
			jobs = [];
		}
		if (!scale) return;
		if (
			!last ||
			last.revision !== revision ||
			Math.hypot(x - last.x, z - last.z, eye.altitude - last.altitude) >= 5
		)
			plan(revision);
		let uploads = 0;
		for (
			let steps = 0;
			jobs.length && steps < 16 && uploads < 2 && performance.now() < deadline;
			steps++
		) {
			const batch = jobs[0];
			if (!batch) break;
			const step = batch.job?.next();
			if (!step || step.done) {
				batch.job = undefined;
				jobs.shift();
			} else if (step.value === "upload") {
				uploads++;
			} else if (step.value === "defer") {
				jobs.shift();
			}
		}
	};
	return Object.assign(dress, {
		/** True while plants are still to appear: the models load, the plan is stale or a build is queued. */
		pending: (revision: number) =>
			floraPending({
				preparing,
				enabled: density > 0,
				planned: last?.revision,
				revision,
				queued: jobs.length,
			}),
	});
}
