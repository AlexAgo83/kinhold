import { loadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { registerBuiltInLoaders } from "@babylonjs/loaders/dynamic.js";
import { addGeneratedHelmets } from "./figure-helmets";
import { type ModelId, studioModels } from "./model-manifest";
import { isObjectModel, loadObject, objectSummary } from "./model-objects";
import { placeMaterial } from "./place-models";

registerBuiltInLoaders();

function modelUrl(id: ModelId) {
	const entry = studioModels.find((model) => model.id === id);
	if (!entry) throw new Error(`Missing model asset: ${id}`);
	if (entry.output.startsWith("assets/places/"))
		return new URL(
			`../../assets/places/${id.replace("place-", "")}.glb?no-inline`,
			import.meta.url,
		).href;
	return entry.output.startsWith("assets/ford/flora/")
		? new URL(`../../assets/ford/flora/${id}.glb?no-inline`, import.meta.url)
				.href
		: new URL(`../../assets/ford/${id}.glb?no-inline`, import.meta.url).href;
}

/** The hunting spoils' models (tools/animation/game_items.py), which are never worn. */
export const loadGameItems = (scene: Scene) =>
	loadAssetContainerAsync(
		new URL("../../assets/ford/items/game-items.glb?no-inline", import.meta.url)
			.href,
		scene,
		{ pluginExtension: ".glb" },
	);

// shortcut: the figure file stays loaded for the scene's life once an item was shown; free it if the studio grows.
const figures = new WeakMap<Scene, Promise<TransformNode[]>>();
/** The figure file's nodes and the spoils', whose item models the objects reuse, loaded once per scene. */
function figureNodes(scene: Scene) {
	let nodes = figures.get(scene);
	if (!nodes) {
		nodes = Promise.all([
			loadFile(scene, "man-average-outfit"),
			loadGameItems(scene),
		]).then((files) =>
			files.flatMap((file) => [...file.transformNodes, ...file.meshes]),
		);
		figures.set(scene, nodes);
	}
	return nodes;
}

export function loadModel(scene: Scene, id: ModelId) {
	return isObjectModel(id)
		? loadObject(scene, id, () => figureNodes(scene))
		: loadFile(scene, id);
}

async function loadFile(scene: Scene, id: ModelId) {
	const container = await loadAssetContainerAsync(modelUrl(id), scene, {
		pluginExtension: ".glb",
		pluginOptions: { gltf: { animationStartMode: 0 } },
	});
	if (id.endsWith("-average-outfit"))
		await addGeneratedHelmets(scene, container);
	// The place models are drawn as the game draws them: matte, with the fill, in the boxes' colours.
	if (id.startsWith("place-"))
		for (const mesh of container.meshes)
			if (mesh.material)
				mesh.material = placeMaterial(scene, mesh.material.name);
	return container;
}

type Gltf = {
	accessors: { count: number }[];
	meshes: {
		primitives: { indices?: number; attributes: { POSITION: number } }[];
	}[];
	nodes: { mesh?: number }[];
	animations?: unknown[];
};

const summaries = new Map<
	ModelId,
	Promise<Awaited<ReturnType<typeof readSummary>>>
>();

export function modelSummary(id: ModelId) {
	let summary = summaries.get(id);
	if (!summary) {
		summary = (
			isObjectModel(id)
				? objectSummary(id, figureNodes)
				: readSummary(modelUrl(id))
		).catch((error: unknown) => {
			summaries.delete(id);
			throw error;
		});
		summaries.set(id, summary);
	}
	return summary;
}

/** Triangles and animations of one model file, read from its glTF JSON. A preview that adds generated parts (the helmets of `addGeneratedHelmets`) draws more than this counts. */
async function readSummary(url: string) {
	// GLB puts the file length and glTF JSON ahead of its geometry and textures.
	const response = await fetch(url);
	const reader = response.body?.getReader();
	if (!response.ok || !reader)
		throw new Error(`Cannot read model metadata: ${response.status}`);
	try {
		const chunks: Uint8Array[] = [];
		let received = 0;
		const readThrough = async (length: number) => {
			while (received < length) {
				const { value, done } = await reader.read();
				if (done) throw new Error("Incomplete GLB metadata");
				chunks.push(value);
				received += value.length;
			}
			const bytes = new Uint8Array(length);
			let offset = 0;
			for (const chunk of chunks) {
				const part = chunk.subarray(0, length - offset);
				bytes.set(part, offset);
				offset += part.length;
			}
			return bytes;
		};
		const header = new DataView((await readThrough(20)).buffer);
		if (
			header.getUint32(0, true) !== 0x46546c67 ||
			header.getUint32(16, true) !== 0x4e4f534a
		)
			throw new Error("Expected GLB with a JSON chunk");
		const bytes = header.getUint32(8, true);
		const end = 20 + header.getUint32(12, true);
		if (end > bytes) throw new Error("Invalid GLB chunk length");
		const gltf: Gltf = JSON.parse(
			new TextDecoder().decode((await readThrough(end)).subarray(20)),
		);
		let triangles = 0;
		for (const { mesh } of gltf.nodes) {
			if (mesh === undefined) continue;
			for (const { indices, attributes } of gltf.meshes[mesh]?.primitives ??
				[]) {
				triangles +=
					(gltf.accessors[indices ?? attributes.POSITION]?.count ?? 0) / 3;
			}
		}
		return { bytes, triangles, animations: gltf.animations?.length ?? 0 };
	} finally {
		void reader.cancel().catch(() => undefined);
	}
}

/**
 * Disposes an engine and loses its canvas's WebGL context at once. A disposed engine leaves its context alive until the garbage collector
 * runs: past 16 the browser drops the oldest, which is the game's own, and its view goes white.
 */
export function disposeEngine(
	engine: { dispose(): void },
	canvas: HTMLCanvasElement,
) {
	engine.dispose();
	(canvas.getContext("webgl2") as WebGL2RenderingContext | null)
		?.getExtension("WEBGL_lose_context")
		?.loseContext();
}
