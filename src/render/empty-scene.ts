import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { registerBuiltInLoaders } from "@babylonjs/loaders/dynamic.js";

export function startEmptyScene(canvas: HTMLCanvasElement): void {
	registerBuiltInLoaders();
	const engine = new Engine(canvas);
	const scene = new Scene(engine);
	// Clearing directly keeps the empty scene independent of cameras and meshes.
	engine.runRenderLoop(() => engine.clear(scene.clearColor, true, true));
	window.addEventListener("resize", () => engine.resize());
}
