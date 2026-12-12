import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { Region } from "./region-terrain";

// Keep the water above shallow rises left by the coarser world underlay.
const surfaceOffset = 1.65;
// Half the width of the drawn water ribbon on each side of the flow line.
const reach = 18;

export function riverDistance(path: Region["river"], x: number, z: number) {
	return nearestFlow(path, x, z).distance;
}

/** Height of the drawn water surface over a point, or -Infinity away from the river. */
export function riverSurface(path: Region["river"], x: number, z: number) {
	const { distance, surface } = nearestFlow(path, x, z);
	return distance <= reach ? surface + surfaceOffset : Number.NEGATIVE_INFINITY;
}

/** The point of the flow line nearest a place, at the water surface: where the river is heard from. */
export function riverPoint(path: Region["river"], x: number, z: number) {
	const { point, surface } = nearestFlow(path, x, z);
	if (Number.isFinite(surface))
		return [point.x, surface + surfaceOffset, point.z] as const;
	// Far past either end the search window holds no segment: the nearer end is heard instead.
	const [ex = 0, ez = 0, ey = 0] =
		[path[0], path.at(-1)]
			.filter((end) => end !== undefined)
			.sort(
				(a, b) =>
					Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z),
			)[0] ?? [];
	return [ex, ey + surfaceOffset, ez] as const;
}

function nearestFlow(path: Region["river"], x: number, z: number) {
	let best = Number.POSITIVE_INFINITY;
	let surface = Number.NEGATIVE_INFINITY;
	let point = { x, z };
	const index = Math.round((z - (path[0]?.[1] ?? 0)) / 8);
	for (
		let i = Math.max(1, index - 3);
		i <= Math.min(path.length - 1, index + 3);
		i++
	) {
		const [ax = 0, az = 0, ay = 0] = path[i - 1] ?? [];
		const [bx = 0, bz = 0, by = 0] = path[i] ?? [];
		const dx = bx - ax;
		const dz = bz - az;
		const t = Math.max(
			0,
			Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)),
		);
		const distance = Math.hypot(x - ax - dx * t, z - az - dz * t);
		if (distance < best) {
			best = distance;
			surface = ay + (by - ay) * t;
			point = { x: ax + dx * t, z: az + dz * t };
		}
	}
	return { distance: best, surface, point };
}

/** One current texture per scene: the baked river and the generated rivers' sheets share it and its flow. */
const currents = new WeakMap<Scene, Texture>();

function currentTexture(scene: Scene) {
	const known = currents.get(scene);
	if (known) return known;
	const width = 64;
	const length = 128;
	const texels = new Uint8Array(width * length * 4);
	for (let row = 0; row < length; row++) {
		const v = (2 * Math.PI * row) / length;
		for (let col = 0; col < width; col++) {
			const u = (col / (width - 1)) * 2 - 1;
			const ripple =
				Math.sin(v * 7 + 4 * u + Math.sin(v * 2 + u * 13)) *
				Math.sin(v * 3 - u * 23);
			const foam = Math.max(0, ripple - 0.6) * 22;
			const shallow = Math.abs(u) ** 2 * 24;
			texels.set(
				[39 + shallow + foam, 99 + shallow + foam, 116 + foam, 255],
				(row * width + col) * 4,
			);
		}
	}
	const texture = RawTexture.CreateRGBATexture(
		texels,
		width,
		length,
		scene,
		true,
		false,
		Texture.TRILINEAR_SAMPLINGMODE,
	);
	texture.wrapU = Texture.CLAMP_ADDRESSMODE;
	texture.wrapV = Texture.WRAP_ADDRESSMODE;
	currents.set(scene, texture);
	return texture;
}

/**
 * The river's water: one look for the baked river and the generated rivers alike (region-water.ts draws
 * the generated ones), its current read across the channel (u, 0.5 on the line, 1 at the edge) and along it.
 */
export function riverMaterial(scene: Scene) {
	const material = new StandardMaterial("river", scene);
	material.diffuseTexture = currentTexture(scene);
	material.emissiveColor.set(0.025, 0.085, 0.11);
	material.specularColor.set(0.1, 0.14, 0.16);
	material.specularPower = 64;
	material.alpha = 0.8;
	material.backFaceCulling = false;
	return material;
}

/** Moves the current of every river of the scene downstream: the per-frame update. */
export function riverFlow(scene: Scene) {
	const current = currentTexture(scene);
	let flow = 0;
	return (elapsed: number, reducedMotion: boolean) => {
		if (reducedMotion) return;
		// Subtract distance in the texture lookup to carry ripples towards lower elevations (+Z).
		flow = (flow + elapsed * 0.00015) % 1;
		current.vOffset = -flow;
	};
}

/** The channel metadata records the carved flow line and surface elevation from the erosion pass. */
export function buildRegionRiver(scene: Scene, path: Region["river"]) {
	const material = riverMaterial(scene);

	// Use a cross section at each map sample. The ribbon extends into the
	// generated banks so the relief itself determines the wet shoreline.
	let along = 0;
	let previous: [number, number, number] | undefined;
	const chunk = 32;
	for (let start = 0; start < path.length - 1; start += chunk) {
		const positions: number[] = [];
		const indices: number[] = [];
		const uvs: number[] = [];
		const end = Math.min(start + chunk, path.length - 1);
		const sections = 4;
		for (let j = 0; j <= (end - start) * sections; j++) {
			const i = Math.min(end - 1, start + Math.floor(j / sections));
			const a = path[i];
			const b = path[i + 1];
			if (!a || !b) continue;
			const t = (start * sections + j - i * sections) / sections;
			const before = path[i - 1]?.[0] ?? a[0];
			const after = path[i + 2]?.[0] ?? b[0];
			const startSlope = (b[0] - before) / 2;
			const endSlope = (after - a[0]) / 2;
			const x =
				a[0] +
				(b[0] - a[0]) * t * t * (3 - 2 * t) +
				startSlope * t * (1 - t) ** 2 +
				endSlope * t * t * (t - 1);
			const z = a[1] + (b[1] - a[1]) * t;
			const y = a[2] + (b[2] - a[2]) * t + surfaceOffset;
			if (previous) along += Math.hypot(x - previous[0], z - previous[1]);
			previous = [x, z, y];
			positions.push(x - reach, y, z, x + reach, y, z);
			uvs.push(0, along / 12, 1, along / 12);
			const k = j * 2;
			if (k) indices.push(k - 2, k - 1, k, k - 1, k + 1, k);
		}

		const mesh = new Mesh("river-surface", scene);
		const data = new VertexData();
		data.positions = positions;
		data.indices = indices;
		data.uvs = uvs;
		data.normals = [];
		VertexData.ComputeNormals(positions, indices, data.normals);
		data.applyToMesh(mesh);
		mesh.material = material;
		mesh.isPickable = false;
		mesh.freezeWorldMatrix();
	}
	return riverFlow(scene);
}

/** The terrain in metres from where a new game's company arrives: what its wild loot is laid on. */
export function startGround(
	region: Region,
	height: (x: number, z: number) => number,
	origin = region.start,
) {
	const { x: startX, y: startZ } = origin;
	const { regionMin, regionMax } = region;
	return {
		height: (x: number, y: number) => height(startX + x, startZ + y),
		/** Metres to the river's edge. */
		river: (x: number, y: number) =>
			riverDistance(region.river, startX + x, startZ + y),
		/** At least 20 m inside the region's edge. */
		inside: (x: number, y: number) =>
			Math.min(
				startX + x - regionMin,
				startZ + y - regionMin,
				regionMax - startX - x,
				regionMax - startZ - y,
			) > 20,
	};
}
