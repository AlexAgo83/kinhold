import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Matrix } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import "@babylonjs/core/Meshes/thinInstanceMesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { resources } from "./bench-resources";

const chunkSize = 125;
type Surface = (x: number, z: number) => number;
type TerrainTint = (x: number, z: number) => Color3 | undefined;

export function seeded(x: number, z: number, seed: number): number {
	let n = Math.imul(x ^ seed, 0x45d9f3b) ^ Math.imul(z, 0x119de1f3);
	n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
	return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
}

function terrainData(
	x: number,
	z: number,
	segments: number,
	heightAt: Surface,
	tintAt: TerrainTint,
): VertexData {
	const positions: number[] = [];
	const indices: number[] = [];
	const colors: number[] = [];
	const meadow = Color3.FromHexString(resources.meadowTint);
	const ochre = Color3.FromHexString(resources.ochreTint);
	for (let row = 0; row <= segments; row++) {
		for (let col = 0; col <= segments; col++) {
			const dx = (col * chunkSize) / segments;
			const dz = (row * chunkSize) / segments;
			const h = heightAt(x + dx, z + dz);
			const tint =
				tintAt(x + dx, z + dz) ??
				Color3.Lerp(meadow, ochre, 0.24 + 0.18 * Math.sin(h / 5));
			positions.push(dx, h, dz);
			colors.push(tint.r, tint.g, tint.b, 1);
			if (col && row) {
				const i = positions.length / 3 - 1;
				const above = i - segments - 1;
				indices.push(above - 1, above, i - 1, above, i, i - 1);
			}
		}
	}
	const normals: number[] = [];
	VertexData.ComputeNormals(positions, indices, normals);
	// Skirts conceal T-junctions without pulling the surface normals sideways.
	const stride = segments + 1;
	const edges = [
		(i: number) => i,
		(i: number) => i * stride + segments,
		(i: number) => segments * stride + segments - i,
		(i: number) => (segments - i) * stride,
	];
	for (const edge of edges) {
		const base = positions.length / 3;
		for (let i = 0; i <= segments; i++) {
			const v = edge(i);
			const [px = 0, py = 0, pz = 0] = positions.slice(v * 3, v * 3 + 3);
			positions.push(px, py - 4, pz);
			normals.push(...normals.slice(v * 3, v * 3 + 3));
			colors.push(...colors.slice(v * 4, v * 4 + 4));
			if (i)
				indices.push(edge(i - 1), base + i - 1, v, v, base + i - 1, base + i);
		}
	}
	const data = new VertexData();
	data.positions = positions;
	data.indices = indices;
	data.normals = normals;
	data.colors = colors;
	return data;
}

function vegetationData(): VertexData {
	const data = new VertexData();
	data.positions = [
		-1, 0, 0, 1, 0, 0, 0.65, 1, 0, -0.5, 1.4, 0, 0, 0, -1, 0, 0, 1, 0, 1, 0.65,
		0, 1.4, -0.5,
	];
	data.indices = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
	data.normals = [];
	VertexData.ComputeNormals(data.positions, data.indices, data.normals);
	data.colors = Array.from({ length: 8 }, (_, i) =>
		i % 4 < 2 ? [0.24, 0.34, 0.13, 1] : [0.52, 0.62, 0.24, 1],
	).flat();
	return data;
}

type Chunk = {
	x: number;
	z: number;
	segments: number;
	ground: Mesh;
	grass: Mesh;
};

export function createTerrain(
	scene: Scene,
	seed: number,
	radius: number,
	plants: number,
	worldSize: number,
	heightAt: Surface,
	options: {
		tintAt?: TerrainTint;
		plantAt?: (x: number, z: number) => boolean;
		grassAnchor?: { x: number; z: number };
		grassScale?: number;
		nearSegments?: number;
	} = {},
) {
	const {
		tintAt = () => undefined,
		plantAt = () => true,
		grassAnchor,
		grassScale = 1,
		nearSegments = 32,
	} = options;
	const cells = worldSize / chunkSize;
	const chunks = new Map<number, Chunk>();
	const soil = new StandardMaterial(resources.soil, scene);
	soil.specularColor.set(0, 0, 0);
	const grassMaterial = new StandardMaterial(resources.grass, scene);
	grassMaterial.backFaceCulling = false;
	grassMaterial.specularColor.set(0, 0, 0);
	const grassData = vegetationData();
	let centerX = -1;
	let centerZ = -1;
	let previousOriginX = Infinity;
	let previousOriginZ = Infinity;

	return (x: number, z: number, originX: number, originZ: number) => {
		const cx = Math.floor(x / chunkSize);
		const cz = Math.floor(z / chunkSize);
		if (
			cx === centerX &&
			cz === centerZ &&
			originX === previousOriginX &&
			originZ === previousOriginZ
		)
			return chunks.size;
		centerX = cx;
		centerZ = cz;
		previousOriginX = originX;
		previousOriginZ = originZ;
		for (const [id, chunk] of chunks) {
			if (Math.max(Math.abs(chunk.x - cx), Math.abs(chunk.z - cz)) > radius) {
				chunk.ground.dispose();
				chunk.grass.dispose();
				chunks.delete(id);
			}
		}
		for (
			let row = Math.max(0, cz - radius);
			row <= Math.min(cells - 1, cz + radius);
			row++
		) {
			for (
				let col = Math.max(0, cx - radius);
				col <= Math.min(cells - 1, cx + radius);
				col++
			) {
				const id = row * cells + col;
				const distance = Math.max(Math.abs(col - cx), Math.abs(row - cz));
				const segments = distance <= 1 ? nearSegments : distance <= 2 ? 16 : 8;
				const wx = col * chunkSize;
				const wz = row * chunkSize;
				let chunk = chunks.get(id);
				if (!chunk) {
					const grass = new Mesh(resources.grass, scene);
					grassData.applyToMesh(grass);
					grass.material = grassMaterial;
					const matrices = new Float32Array(plants * 16);
					let planted = 0;
					for (let i = 0; i < plants; i++) {
						const dx = seeded(id, i * 3, seed) * chunkSize;
						const dz = seeded(id, i * 3 + 1, seed) * chunkSize;
						const anchorLocalX = grassAnchor ? grassAnchor.x - wx : Infinity;
						const anchorLocalZ = grassAnchor ? grassAnchor.z - wz : Infinity;
						const byFord =
							i < plants * 0.65 &&
							anchorLocalX >= 0 &&
							anchorLocalX <= chunkSize &&
							anchorLocalZ >= 0 &&
							anchorLocalZ <= chunkSize;
						const spread = (sample: number, anchor: number) => {
							const left = Math.max(0, anchor - 25);
							return (
								left +
								(sample / chunkSize) * (Math.min(chunkSize, anchor + 25) - left)
							);
						};
						const px = byFord ? spread(dx, anchorLocalX) : dx;
						const pz = byFord ? spread(dz, anchorLocalZ) : dz;
						if (!plantAt(wx + px, wz + pz)) continue;
						const size = (0.5 + seeded(id, i * 3 + 2, seed) * 2) * grassScale;
						const transform = Matrix.Scaling(size, size, size).multiply(
							Matrix.RotationY(px * 7),
						);
						transform.setTranslationFromFloats(
							px,
							heightAt(wx + px, wz + pz) - 0.15 * grassScale,
							pz,
						);
						transform.copyToArray(matrices, planted++ * 16);
					}
					grass.thinInstanceSetBuffer(
						resources.matrix,
						matrices.subarray(0, planted * 16),
						16,
					);
					const ground = new Mesh(resources.ground, scene);
					ground.material = soil;
					chunk = { x: col, z: row, segments: 0, ground, grass };
					chunks.set(id, chunk);
				}
				if (chunk.segments !== segments) {
					terrainData(wx, wz, segments, heightAt, tintAt).applyToMesh(
						chunk.ground,
					);
					chunk.segments = segments;
				}
				chunk.ground.position.set(wx - originX, 0, wz - originZ);
				chunk.grass.position.copyFrom(chunk.ground.position);
			}
		}
		return chunks.size;
	};
}
