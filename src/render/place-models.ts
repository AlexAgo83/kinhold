import { loadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader.js";
import { MultiMaterial } from "@babylonjs/core/Materials/multiMaterial.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { registerBuiltInLoaders } from "@babylonjs/loaders/dynamic.js";

/**
 * The Blender models of the places (tools/animation/places_kit.py): the hut, a palisade post and a hearth. Each file is
 * merged into one hidden mesh to instance. The file's PBR materials come out grey, so every slot becomes a matte
 * standard material of the colour its box had, in the order the script lists them, with a fill so shade is not black.
 */
/** The share of its colour a face shows with no light on it. */
const fill = 0.35;

export type PlaceModel = "hut" | "post" | "hearth";

/** The colour of each material of the models, by the name the script gives it (the boxes' colours). */
const colours: Record<string, [number, number, number]> = {
	daub: [0.62, 0.55, 0.45],
	thatch: [0.72, 0.62, 0.34],
	timber: [0.45, 0.34, 0.22],
	hearth: [0.3, 0.28, 0.27],
};
/** The materials of each model in the order of its slots. */
const slots: Record<PlaceModel, string[]> = {
	hut: ["daub", "thatch"],
	post: ["timber"],
	hearth: ["hearth"],
};

/** A matte standard material of a model material's colour, with the fill: how the game and the studio draw it. */
export function placeMaterial(scene: Scene, material: string) {
	const base = colours[material] ?? colours.daub ?? [0.6, 0.55, 0.45];
	const standard = new StandardMaterial(`place ${material}`, scene);
	standard.diffuseColor = new Color3(base[0], base[1], base[2]);
	// The scene has no fill light: a face turned from the sun would be black, so a share of the colour shows anyway.
	standard.emissiveColor = standard.diffuseColor.scale(fill);
	standard.specularColor = Color3.Black();
	standard.freeze();
	return standard;
}

/** Starts loading the models; `ready` is told each time one arrives, and `models` holds those that have. */
export function loadPlaceModels(scene: Scene, ready: () => void) {
	const models = new Map<PlaceModel, Mesh>();
	registerBuiltInLoaders();
	for (const name of Object.keys(slots) as PlaceModel[])
		loadAssetContainerAsync(
			new URL(`../../assets/places/${name}.glb?no-inline`, import.meta.url)
				.href,
			scene,
			{ pluginExtension: ".glb" },
		)
			.then((container) => {
				container.addAllToScene();
				const parts = container.meshes.filter(
					(mesh): mesh is Mesh =>
						mesh instanceof Mesh && mesh.getTotalVertices() > 0,
				);
				const merged = Mesh.MergeMeshes(
					parts,
					true,
					true,
					undefined,
					false,
					true,
				);
				if (!merged) return;
				merged.name = `place ${name}`;
				const plain = (at: number) =>
					placeMaterial(scene, slots[name][at] ?? "daub");
				if (merged.material instanceof MultiMaterial) {
					const multi = new MultiMaterial(`place ${name}`, scene);
					for (let at = 0; at < merged.material.subMaterials.length; at++)
						multi.subMaterials.push(plain(at));
					merged.material = multi;
				} else merged.material = plain(0);
				merged.parent = null;
				merged.isVisible = false;
				merged.isPickable = false;
				models.set(name, merged);
				ready();
			})
			.catch(() => {});
	return models;
}
