import { loadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { registerBuiltInLoaders } from "@babylonjs/loaders/dynamic.js";
import { type ModelId, studioModels } from "./model-manifest";

registerBuiltInLoaders();

function modelUrl(id: ModelId) {
	const entry = studioModels.find((model) => model.id === id);
	if (!entry) throw new Error(`Missing model asset: ${id}`);
	return entry.output.startsWith("assets/ford/flora/")
		? new URL(`../../assets/ford/flora/${id}.glb?no-inline`, import.meta.url)
				.href
		: new URL(`../../assets/ford/${id}.glb?no-inline`, import.meta.url).href;
}

export function loadModel(scene: Scene, id: ModelId) {
	return loadAssetContainerAsync(modelUrl(id), scene, {
		pluginExtension: ".glb",
		pluginOptions: { gltf: { animationStartMode: 0 } },
	});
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
		summary = readSummary(modelUrl(id)).catch((error: unknown) => {
			summaries.delete(id);
			throw error;
		});
		summaries.set(id, summary);
	}
	return summary;
}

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
