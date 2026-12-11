import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { saltWeights } from "./salt-tint";

/**
 * Still water on the generated ground (docs/design/biomes.md): Saltmeadow's shallow mirror pools and
 * Lanternfell's cold lake. Both are drawn the way the river is, as a sheet that runs into the relief so
 * the ground itself draws the shore: a wet sample holds the water's surface, a dry corner of a wet cell
 * drops just under the ground, and the depth test cuts the sheet where it meets the bank.
 */

/** The cold lake of the world, as the simulation works it out: a flat surface within a radius. */
export type StillLake = { x: number; y: number; radius: number; level: number };

/** What the app hands the renderer about still water (the simulation's values, read as data). */
export type StillWater = {
	/** How deep a full Saltmeadow pool hollow is, in metres. */
	poolDepth: number;
	lake?: StillLake;
};

/** Metres between the samples of a water sheet: the pools span hundreds of metres. */
const step = 8;
/** A pool fills its hollow to this far below the brim, so the pale crust rings it. */
const brim = 0.08;
/** How far under the ground a dry corner of a wet cell goes. */
const sink = 0.4;

/** One material per kind of water, shared by every tile. */
export function stillWaterMaterials(scene: Scene) {
	// Saltmeadow: a pale sheet that mirrors the glare of the sky.
	const pool = new StandardMaterial("salt-pool", scene);
	pool.diffuseColor = new Color3(0.6, 0.7, 0.74);
	pool.emissiveColor = new Color3(0.16, 0.19, 0.21);
	pool.specularColor = new Color3(0.75, 0.75, 0.72);
	pool.specularPower = 128;
	pool.alpha = 0.78;
	// Lanternfell: dark, cold and nearly opaque.
	const lake = new StandardMaterial("cold-lake", scene);
	lake.diffuseColor = new Color3(0.07, 0.12, 0.15);
	lake.emissiveColor = new Color3(0.02, 0.045, 0.06);
	lake.specularColor = new Color3(0.35, 0.38, 0.4);
	lake.specularPower = 96;
	lake.alpha = 0.92;
	for (const material of [pool, lake]) {
		material.backFaceCulling = false;
		// Draw over the ground where the two are a few centimetres apart, so the shallows do not flicker.
		material.zOffset = -1;
	}
	return { pool, lake };
}

/**
 * The still water of one tile, or nothing where it has none. `salt` reads the alpha byte of the
 * generated ground (salt-tint.ts), which says how far down a pool hollow a sample lies.
 */
export function buildTileWater(
	scene: Scene,
	materials: ReturnType<typeof stillWaterMaterials>,
	originX: number,
	originZ: number,
	size: number,
	height: (x: number, z: number) => number,
	salt: ((x: number, z: number) => number) | undefined,
	water: StillWater,
) {
	const side = size / step + 1;
	const surface = new Float32Array(side * side);
	/** 0 dry, 1 pool, 2 lake. */
	const kind = new Uint8Array(side * side);
	const { lake } = water;
	const lakeNear =
		lake !== undefined &&
		Math.max(
			Math.abs(lake.x - (originX + size / 2)),
			Math.abs(lake.y - (originZ + size / 2)),
		) <
			size / 2 + lake.radius;
	for (let row = 0; row < side; row++)
		for (let column = 0; column < side; column++) {
			const x = originX + column * step;
			const z = originZ + row * step;
			const at = row * side + column;
			const ground = height(x, z);
			surface[at] = ground - sink;
			if (
				lakeNear &&
				lake &&
				lake.level > ground &&
				(x - lake.x) * (x - lake.x) + (z - lake.y) * (z - lake.y) <
					lake.radius * lake.radius
			) {
				surface[at] = lake.level;
				kind[at] = 2;
				continue;
			}
			if (!salt) continue;
			const depth =
				(saltWeights(salt(x, z))?.pool ?? 0) * water.poolDepth - brim;
			if (depth > 0) {
				surface[at] = ground + depth;
				kind[at] = 1;
			}
		}
	const sheets: Mesh[] = [];
	for (const wanted of [1, 2] as const) {
		const indices: number[] = [];
		for (let row = 0; row < side - 1; row++)
			for (let column = 0; column < side - 1; column++) {
				const a = row * side + column;
				const corners = [a, a + 1, a + side, a + side + 1];
				const kinds = corners.map((corner) => kind[corner] as number);
				// A cell the lake reaches is lake; one only pools reach is pool.
				const cell = kinds.includes(2) ? 2 : kinds.includes(1) ? 1 : 0;
				if (cell === wanted)
					indices.push(a, a + side, a + 1, a + 1, a + side, a + side + 1);
			}
		if (!indices.length) continue;
		const positions = new Float32Array(side * side * 3);
		for (let at = 0; at < side * side; at++) {
			positions[at * 3] = originX + (at % side) * step;
			positions[at * 3 + 1] = surface[at] as number;
			positions[at * 3 + 2] = originZ + Math.floor(at / side) * step;
		}
		const normals: number[] = [];
		VertexData.ComputeNormals(positions, indices, normals);
		const data = new VertexData();
		data.positions = positions;
		data.indices = indices;
		data.normals = normals;
		const mesh = new Mesh(wanted === 1 ? "salt-pools" : "cold-lake", scene);
		data.applyToMesh(mesh);
		mesh.material = wanted === 1 ? materials.pool : materials.lake;
		mesh.isPickable = false;
		mesh.freezeWorldMatrix();
		sheets.push(mesh);
	}
	return {
		/** How many cells of each kind of water the tile draws, for the tests and the notes. */
		meshes: sheets,
		dispose: () => {
			for (const mesh of sheets) mesh.dispose();
		},
	};
}
