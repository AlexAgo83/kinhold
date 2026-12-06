import "@babylonjs/core/Layers/effectLayerSceneComponent.js";
import { HighlightLayer } from "@babylonjs/core/Layers/highlightLayer.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { MapPoint } from "../sim/point";

/** What lies under the pointer: a key that names it, and the meshes that make it up. */
export type Hovered = { key: string; meshes: () => readonly unknown[] };

const glow = Color3.FromHexString("#f7e5b3");

/**
 * Lights up whatever interactive thing the pointer rests on (a character, a chest, loot, a bush).
 * `find` takes a point in CSS pixels on the canvas; nothing glows while a button is held.
 */
export function regionHover(
	canvas: HTMLCanvasElement,
	scene: Scene,
	find: (screen: MapPoint) => Hovered | undefined,
) {
	let layer: HighlightLayer | undefined;
	let shown: { key: string; meshes: Mesh[] } | undefined;
	const clear = () => {
		if (!shown) return;
		for (const mesh of shown.meshes)
			if (!mesh.isDisposed()) layer?.removeMesh(mesh);
		shown = undefined;
		canvas.style.cursor = "";
	};
	canvas.addEventListener("pointermove", (event) => {
		if (event.buttons) return clear();
		const bounds = canvas.getBoundingClientRect();
		const found = find({
			x: event.clientX - bounds.left,
			y: event.clientY - bounds.top,
		});
		if (found?.key === shown?.key) return;
		clear();
		if (!found) return;
		layer ??= new HighlightLayer("hover", scene, {
			blurHorizontalSize: 0.7,
			blurVerticalSize: 0.7,
		});
		const meshes = found
			.meshes()
			.filter((mesh): mesh is Mesh => mesh instanceof Mesh);
		for (const mesh of meshes) layer.addMesh(mesh, glow);
		shown = { key: found.key, meshes };
		canvas.style.cursor = "pointer";
	});
	canvas.addEventListener("pointerleave", clear);
}
