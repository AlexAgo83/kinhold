import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { registerBuiltInLoaders } from "@babylonjs/loaders/dynamic.js";

import { resources } from "./bench-resources";

export function startEmptyScene(canvas: HTMLCanvasElement): void {
	registerBuiltInLoaders();
	const query = new URLSearchParams(window.location.search);
	if (query.get(resources.bench) === resources.enabled) {
		void import("./bench-scene").then(({ startBenchScene }) =>
			startBenchScene(canvas, query),
		);
		return;
	}
	const engine = new Engine(canvas);
	const scene = new Scene(engine);
	// Clearing directly keeps the empty scene independent of cameras and meshes.
	engine.runRenderLoop(() => engine.clear(scene.clearColor, true, true));
	window.addEventListener("resize", () => engine.resize());
}
