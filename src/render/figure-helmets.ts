import type { AssetContainer } from "@babylonjs/core/assetContainer.js";
import { loadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";

/**
 * Helmets made outside the figure files, as `garment-helmet-<variant>`: the Studio lists each as a
 * variant of the helmet slot. Each file holds one mesh, brim plane at height 0, centred on the brim and
 * 1 m across it (tools/animation/prepare_generated_helmet.py writes it so).
 */
const generated = {
	hammered: new URL(
		"../../assets/ford/gear/helmet-hammered.glb?no-inline",
		import.meta.url,
	).href,
	// Modelled here by tools/animation/build_helmet_variants.py (M-2187).
	leather: new URL(
		"../../assets/ford/gear/helmet-leather.glb?no-inline",
		import.meta.url,
	).href,
	coif: new URL(
		"../../assets/ford/gear/helmet-coif.glb?no-inline",
		import.meta.url,
	).href,
	skullcap: new URL(
		"../../assets/ford/gear/helmet-skullcap.glb?no-inline",
		import.meta.url,
	).href,
	crest: new URL(
		"../../assets/ford/gear/helmet-crest.glb?no-inline",
		import.meta.url,
	).href,
	great: new URL(
		"../../assets/ford/gear/helmet-great.glb?no-inline",
		import.meta.url,
	).href,
	skull: new URL(
		"../../assets/ford/gear/helmet-skull.glb?no-inline",
		import.meta.url,
	).href,
} as const;

/** The figure helmet's brim, in its own space: its width across and the height of its lowest band. */
function brimOf(points: readonly { min: Vector3; max: Vector3 }[]) {
	const min = new Vector3(Infinity, Infinity, Infinity);
	const max = new Vector3(-Infinity, -Infinity, -Infinity);
	for (const box of points) {
		min.minimizeInPlace(box.min);
		max.maximizeInPlace(box.max);
	}
	return { width: max.x - min.x, centre: min.add(max).scale(0.5), low: min.y };
}

/**
 * Seats each generated helmet where the figure's own helmet sits, on the head bone: the same place and
 * tilt, the brim as wide as the figure helmet's brim, its plane on that brim's lowest band.
 */
export async function addGeneratedHelmets(
	scene: Scene,
	figure: AssetContainer,
) {
	const original = [...figure.transformNodes, ...figure.meshes].find(
		({ name }) => name === "garment-helmet",
	);
	if (!original?.parent) return;
	const brim = brimOf(
		[original, ...original.getChildMeshes(false)]
			.filter((mesh): mesh is Mesh => mesh instanceof Mesh)
			.filter((mesh) => mesh.getTotalVertices() > 0)
			.map((mesh) => {
				const { minimum, maximum } = mesh.getBoundingInfo().boundingBox;
				return { min: minimum, max: maximum };
			}),
	);
	for (const [variant, url] of Object.entries(generated)) {
		const helmet = await loadAssetContainerAsync(url, scene, {
			pluginExtension: ".glb",
		});
		// The loader's root node becomes the garment: it takes the figure helmet's place on the head bone.
		const [root, ...meshes] = helmet.meshes;
		if (!root) continue;
		root.name = `garment-helmet-${variant}`;
		root.parent = original.parent as TransformNode;
		root.position.copyFrom(original.position);
		root.rotationQuaternion = original.rotationQuaternion?.clone() ?? null;
		root.rotation.copyFrom(original.rotation);
		root.scaling.setAll(1);
		for (const mesh of meshes) {
			mesh.parent = root;
			mesh.rotationQuaternion = null;
			mesh.rotation.setAll(0);
			mesh.scaling.setAll(brim.width);
			mesh.position.set(brim.centre.x, brim.low, brim.centre.z);
		}
		figure.meshes.push(...helmet.meshes);
		figure.materials.push(...helmet.materials);
		figure.textures.push(...helmet.textures);
	}
}
