import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import "@babylonjs/core/Meshes/thinInstanceMesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { benchOff, finishScale } from "./bench-off";
import { type FloraSite, floraChunkSize, prepareFordFlora } from "./ford-flora";
import { patchDistance } from "./region-ground";

const trees = {
	island_tree_01: { size: 5.325, centre: 2.495 },
	island_tree_02: { size: 4.46, centre: 1.686 },
	tree_small_02: { size: 4.812, centre: 2.248 },
};

function treeCards(scene: Scene) {
	const sources = new Map<string, Mesh[]>();
	return (id: string) => {
		const existing = sources.get(id);
		if (existing) return existing;
		const tree = trees[id as keyof typeof trees];
		const material = new StandardMaterial("tree-impostor", scene);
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

export function createRegionFlora(
	scene: Scene,
	site: FloraSite,
	loaded: (x: number, z: number) => boolean,
) {
	const size = floraChunkSize;
	const reach = 300;
	const chunks = new Map<string, { signature: number; batches: Mesh[] }>();
	const cards = treeCards(scene);
	let flora: Awaited<ReturnType<typeof prepareFordFlora>> | undefined;
	if (!benchOff("flora")) {
		void prepareFordFlora(scene, site)
			.then((value) => {
				flora = value;
			})
			.catch((error: unknown) => console.error(error));
	}
	let density = finishScale("vegetation");
	let pending: (() => void)[] = [];
	let last:
		| { x: number; y: number; z: number; ground: number; revision: number }
		| undefined;
	const clear = (id: string) => {
		for (const mesh of chunks.get(id)?.batches ?? []) mesh.dispose();
		chunks.delete(id);
	};
	return (
		x: number,
		y: number,
		z: number,
		ground: number,
		revision: number,
		building: boolean,
	) => {
		if (!flora) return;
		const scale = finishScale("vegetation");
		const rebuild = density !== scale;
		if (rebuild) {
			density = scale;
			for (const id of chunks.keys()) clear(id);
		}
		if (
			rebuild ||
			!last ||
			last.revision !== revision ||
			Math.hypot(x - last.x, y - last.y, z - last.z) >= 5 ||
			Math.abs(ground - last.ground) >= 8
		) {
			last = { x, y, z, ground, revision };
			const wanted = new Set<string>();
			const jobs: { gap: number; apply: () => void }[] = [];
			const scatter = flora.batches;
			for (
				let row = Math.floor((z - reach) / size);
				row <= Math.floor((z + reach) / size);
				row++
			) {
				for (
					let col = Math.floor((x - reach) / size);
					col <= Math.floor((x + reach) / size);
					col++
				) {
					const px = col * size;
					const pz = row * size;
					if (!scale || !loaded(px + size / 2, pz + size / 2)) continue;
					const gap = Math.hypot(
						patchDistance({ x, y: z }, px, pz, size),
						y - ground,
					);
					if (gap >= reach) continue;
					const id = `${col}:${row}`;
					wanted.add(id);
					const grasses = gap < 70;
					const impostors = gap >= 100;
					const cover = gap < 53 ? 2 : grasses ? 1 : 0;
					const props = gap < 68 ? 3 : gap < 87 ? 2 : gap < 128 ? 1 : 0;
					const signature = cover + 3 * props + 12 * Number(impostors);
					if (chunks.get(id)?.signature === signature) continue;
					jobs.push({
						gap,
						apply: () => {
							const matrices = scatter(
								col,
								row,
								(plant) => {
									if (plant.tree) return true;
									if (plant.ground)
										return cover === 2 || (cover === 1 && plant.reach >= 60);
									return (
										props === 3 ||
										(props === 2 && plant.reach >= 80) ||
										(props === 1 && plant.reach >= 150)
									);
								},
								impostors ? cards : undefined,
							);
							const batches = [...matrices].map(([source, buffer]) => {
								const mesh = source.clone(source.name, null, true);
								// Babylon stores thin-instance matrix attributes on the geometry.
								// A second batch on a shared geometry would replace the first buffer.
								mesh.makeGeometryUnique();
								mesh.isVisible = true;
								mesh.isPickable = false;
								mesh.thinInstanceSetBuffer(
									"matrix",
									new Float32Array(buffer),
									16,
									true,
								);
								mesh.freezeWorldMatrix();
								return mesh;
							});
							clear(id);
							chunks.set(id, { signature, batches });
						},
					});
				}
			}
			for (const id of chunks.keys()) if (!wanted.has(id)) clear(id);
			pending = jobs.sort((a, b) => a.gap - b.gap).map(({ apply }) => apply);
		}
		// Near chunks can hold hundreds of plants. Far tree-only chunks are much cheaper.
		if (!building)
			for (const apply of pending.splice(0, pending.length > 35 ? 4 : 1))
				apply();
	};
}
