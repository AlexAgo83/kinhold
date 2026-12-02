import { loadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { registerBuiltInLoaders } from "@babylonjs/loaders/dynamic.js";
import type { ModelId } from "./model-manifest";

registerBuiltInLoaders();

export function loadModel(scene: Scene, id: ModelId) {
	const url = new URL(`../../assets/ford/${id}.glb?no-inline`, import.meta.url);
	return loadAssetContainerAsync(url.href, scene, {
		pluginExtension: ".glb",
		pluginOptions: { gltf: { animationStartMode: 0 } },
	});
}
