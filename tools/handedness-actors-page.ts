import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { TransformNode as Node } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { loadModel } from "../src/render/model-assets";

/** Loaded in the capture page by tools/handedness-actors.mjs: one figure placed the way a company member is. */
export async function figureAnchors(
	standard: boolean,
	heading: number,
	id: "man-average-outfit" | "woman-average-outfit",
) {
	const canvas = document.createElement("canvas");
	const engine = new Engine(canvas, true);
	const scene = new Scene(engine);
	scene.useRightHandedSystem = !standard;
	const container = await loadModel(scene, id);
	const figure = new Node("figure", scene);
	figure.rotation.y = heading;
	const spawned = container.instantiateModelsToScene((name) => name, false);
	for (const root of spawned.rootNodes) root.parent = figure;
	figure.computeWorldMatrix(true);
	const nodes: TransformNode[] = [];
	for (const root of spawned.rootNodes) {
		nodes.push(root as TransformNode);
		nodes.push(...root.getChildTransformNodes(false));
	}
	for (const node of nodes) node.computeWorldMatrix(true);
	const at = (name: string) => {
		const node = nodes.find((candidate) => candidate.name === name);
		const p = node?.getAbsolutePosition() ?? new Vector3(Number.NaN, 0, 0);
		return [p.x, p.y, p.z] as const;
	};
	const names = nodes.map((node) => node.name);
	engine.dispose();
	canvas.remove();
	return { names, at: Object.fromEntries(names.map((name) => [name, at(name)])) };
}
