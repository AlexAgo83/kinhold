import { BakedVertexAnimationManager } from "@babylonjs/core/BakedVertexAnimation/bakedVertexAnimationManager.js";
import { VertexAnimationBaker } from "@babylonjs/core/BakedVertexAnimation/vertexAnimationBaker.js";
import { loadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader.js";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import "@babylonjs/core/Meshes/thinInstanceMesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { resources } from "./bench-resources";
import { heightAt } from "./bench-terrain";
import { seeded } from "./terrain";

export const characterCount = 300;
const bakeFps = 30;

// Cluster within each primary joint so disconnected limbs cannot weld together.
function distantGeometry(source: Mesh): VertexData {
	const input = VertexData.ExtractFromMesh(source);
	const output = new VertexData();
	const positions: number[] = [];
	const normals: number[] = [];
	const joints: number[] = [];
	const weights: number[] = [];
	const indices: number[] = [];
	const representatives = new Map<number, number>();
	const remap: number[] = [];
	if (
		!input.positions ||
		!input.normals ||
		!input.matricesIndices ||
		!input.matricesWeights ||
		!input.indices
	) {
		throw new Error(resources.setupFailed);
	}
	for (let i = 0; i < input.positions.length / 3; i++) {
		const xyz = Array.from(input.positions.slice(i * 3, i * 3 + 3));
		const skin = Array.from(input.matricesIndices.slice(i * 4, i * 4 + 4));
		const blend = Array.from(input.matricesWeights.slice(i * 4, i * 4 + 4));
		const joint = skin[blend.indexOf(Math.max(...blend))] ?? 0;
		const key = xyz.reduce(
			(value, coordinate) => value * 256 + Math.floor(coordinate / 0.08) + 32,
			joint,
		);
		let vertex = representatives.get(key);
		if (vertex === undefined) {
			vertex = positions.length / 3;
			representatives.set(key, vertex);
			positions.push(...xyz);
			normals.push(...input.normals.slice(i * 3, i * 3 + 3));
			joints.push(...skin);
			weights.push(...blend);
		}
		remap.push(vertex);
	}
	for (let i = 0; i < input.indices.length; i += 3) {
		const a = remap[input.indices[i] ?? -1];
		const b = remap[input.indices[i + 1] ?? -1];
		const c = remap[input.indices[i + 2] ?? -1];
		if (
			a !== undefined &&
			b !== undefined &&
			c !== undefined &&
			a !== b &&
			b !== c &&
			a !== c
		)
			indices.push(a, b, c);
	}
	output.positions = positions;
	output.normals = normals;
	output.matricesIndices = joints;
	output.matricesWeights = weights;
	output.indices = indices;
	return output;
}

export async function createCrowd(
	scene: Scene,
	skinDistance: number,
	seed: number,
) {
	const asset = await loadAssetContainerAsync(resources.asset, scene, {
		pluginExtension: resources.binaryGltf,
		pluginOptions: { gltf: { animationStartMode: 0 } },
	});
	const sources = asset.meshes.filter(
		(mesh): mesh is Mesh => mesh instanceof Mesh && !!mesh.skeleton,
	);
	const reference = sources[0];
	const skeleton = reference?.skeleton;
	const walk = asset.animationGroups.find(
		({ name }) => name === resources.walk,
	);
	if (
		!reference ||
		!skeleton ||
		!walk ||
		sources.some((mesh) => mesh.skeleton !== skeleton)
	)
		throw new Error(resources.setupFailed);

	asset.addAllToScene();
	for (const source of sources) source.isVisible = false;
	walk.start(true);
	walk.pause();
	const animationFps =
		walk.targetedAnimations[0]?.animation.framePerSecond ?? 0;
	const duration = (walk.to - walk.from) / animationFps;
	if (!(duration > 0) || !Number.isFinite(duration))
		throw new Error(resources.setupFailed);
	const frames = Math.round(duration * bakeFps);
	const floatsPerFrame = (skeleton.bones.length + 1) * 16;
	const data = new Float32Array(frames * floatsPerFrame);
	for (let i = 0; i < frames; i++) {
		walk.goToFrame(walk.from + (i * (walk.to - walk.from)) / frames);
		skeleton.prepare(true);
		data.set(skeleton.getTransformMatrices(reference), i * floatsPerFrame);
	}
	const manager = new BakedVertexAnimationManager(scene);
	manager.texture = new VertexAnimationBaker(
		scene,
		reference,
	).textureFromBakedVertexData(data);

	const batches = sources.map((source) => {
		const far = new Mesh(resources.crowd, scene);
		distantGeometry(source).applyToMesh(far);
		far.material = source.material;
		far.sideOrientation = source.sideOrientation;
		far.skeleton = skeleton;
		far.bakedVertexAnimationManager = manager;
		far.alwaysSelectAsActiveMesh = true;
		const matrices = new Float32Array(characterCount * 16);
		const animation = new Float32Array(characterCount * 4);
		far.thinInstanceSetBuffer(resources.matrix, matrices, 16, false);
		far.thinInstanceSetBuffer(resources.bakedSettings, animation, 4, false);
		return { far, matrices, animation };
	});

	const agents = Array.from({ length: characterCount }, (_, i) => ({
		side: ((i % 20) - 9.5) * 4.0 + seeded(i, 0, seed),
		depth: Math.floor(i / 20) * 4.1 + seeded(i, 1, seed),
		phase: Math.floor(seeded(i, 2, seed) * frames),
		near: sources.map((source) => {
			const mesh = source.clone(resources.crowd, null, true);
			mesh.parent = null;
			mesh.setEnabled(false);
			mesh.isVisible = true;
			return mesh;
		}),
	}));
	const position = Vector3.Zero();
	const transform = Matrix.Identity();
	const forward = Vector3.Zero();
	return {
		nearTriangles: sources.reduce(
			(sum, mesh) => sum + mesh.getTotalIndices() / 3,
			0,
		),
		farTriangles: batches.reduce(
			(sum, { far }) => sum + far.getTotalIndices() / 3,
			0,
		),
		update(
			x: number,
			z: number,
			yaw: number,
			originX: number,
			originZ: number,
			eye: Vector3,
			time: number,
		) {
			manager.time = time;
			walk.goToFrame(walk.from + (time % duration) * animationFps);
			Matrix.RotationYToRef(yaw, transform);
			forward.set(Math.sin(yaw), 0, Math.cos(yaw));
			let baked = 0;
			for (const agent of agents) {
				const wx = x + agent.side * forward.z + agent.depth * forward.x;
				const wz = z - agent.side * forward.x + agent.depth * forward.z;
				position.set(wx - originX, heightAt(wx, wz, seed), wz - originZ);
				const live = Vector3.DistanceSquared(position, eye) < skinDistance ** 2;
				for (const mesh of agent.near) {
					mesh.setEnabled(live);
					if (live) {
						mesh.position.copyFrom(position);
						mesh.rotation.y = yaw;
					}
				}
				if (live) continue;
				transform.setTranslation(position);
				for (const { matrices, animation } of batches) {
					transform.copyToArray(matrices, baked * 16);
					animation.set([0, frames - 1, agent.phase, bakeFps], baked * 4);
				}
				baked++;
			}
			for (const { far } of batches) {
				far.thinInstanceCount = baked;
				far.setEnabled(baked > 0);
				far.thinInstanceBufferUpdated(resources.matrix);
				far.thinInstanceBufferUpdated(resources.bakedSettings);
			}
		},
		activeCounts() {
			const first = batches[0]?.far;
			const active = scene.getActiveMeshes();
			const baked =
				first && active.contains(first) ? first.thinInstanceCount : 0;
			const skinned = agents.filter(
				({ near }) => near[0] && active.contains(near[0]),
			).length;
			return { skinned, baked, characters: skinned + baked };
		},
	};
}
