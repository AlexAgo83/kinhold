import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { riverMaterial } from "./region-river";
import { saltWeights } from "./salt-tint";

/**
 * Still water on the generated ground (docs/design/biomes.md): Saltmeadow's shallow mirror pools and
 * Lanternfell's cold lake. Both are drawn the way the river is, as a sheet that runs into the relief so
 * the ground itself draws the shore: a wet sample holds the water's surface, a dry corner of a wet cell
 * drops just under the ground, and the depth test cuts the sheet where it meets the bank.
 */

/** The cold lake of the world, as the simulation works it out: a flat surface within a radius. */
type StillLake = { x: number; y: number; radius: number; level: number };

/** What the app hands the renderer about still water (the simulation's values, read as data). */
export type StillWater = {
	/** How deep a full Saltmeadow pool hollow is, in metres. */
	poolDepth: number;
	lake?: StillLake;
	/** The lakes of the basins of the seed (basin-lakes.ts), drawn as the cold lake is. */
	lakes?: readonly StillLake[];
	/** The height of the sea round the island (island.ts `seaLevel`), in metres. */
	sea?: number;
};

/** Metres between the samples of a water sheet: the pools span hundreds of metres. */
const step = 8;
/** A pool fills its hollow to this far below the brim, so the pale crust rings it. */
const brim = 0.08;
/** How far under the ground a dry corner of a wet cell goes. */
const sink = 0.4;
/** How far over the ground a river's level must be to draw water there, in metres. */
const wet = 0.05;
/** The distance from a river's line at which its current reads as the edge, and the length of one ripple
 * repeat along it, in metres. */
const edge = 20;
const length = 40;

/** One material per kind of water, shared by every tile. */
export function stillWaterMaterials(scene: Scene) {
	// Saltmeadow: a pale sheet that mirrors the glare of the sky.
	const pool = new StandardMaterial("salt-pool", scene);
	pool.diffuseColor = new Color3(0.72, 0.8, 0.83);
	pool.emissiveColor = new Color3(0.34, 0.38, 0.4);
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
	// The generated rivers: the baked river's water and current.
	const river = riverMaterial(scene);
	river.zOffset = -1;
	for (const material of [pool, lake]) {
		material.backFaceCulling = false;
		// Draw over the ground where the two are a few centimetres apart, so the shallows do not flicker.
		material.zOffset = -1;
	}
	return { pool, lake, river };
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
	/**
	 * The rivers' water of the tile, every `step` metres: the level of the surface and the distance to the
	 * river's line, in pairs (NaN where no river is near).
	 */
	river?: Float32Array,
) {
	const side = size / step + 1;
	const surface = new Float32Array(side * side);
	/** 0 dry, 1 pool, 2 lake, 3 river. */
	const kind = new Uint8Array(side * side);
	const near = (lake: StillLake) =>
		Math.max(
			Math.abs(lake.x - (originX + size / 2)),
			Math.abs(lake.y - (originZ + size / 2)),
		) <
		size / 2 + lake.radius;
	const standing = [water.lake, ...(water.lakes ?? [])].filter(
		(lake): lake is StillLake => lake !== undefined && near(lake),
	);
	for (let row = 0; row < side; row++)
		for (let column = 0; column < side; column++) {
			const x = originX + column * step;
			const z = originZ + row * step;
			const at = row * side + column;
			const ground = height(x, z);
			surface[at] = ground - sink;
			// A river is drawn where its level is over the ground: never on a dry bed.
			const level = river?.[at * 2] ?? Number.NaN;
			if (level > ground + wet) {
				surface[at] = level;
				kind[at] = 3;
				continue;
			}
			const lake = standing.find(
				(one) =>
					one.level > ground &&
					(x - one.x) * (x - one.x) + (z - one.y) * (z - one.y) <
						one.radius * one.radius,
			);
			if (lake) {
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
	// The dry corners of a wet cell carry the water's level on, flat, where it is under the ground: the ground
	// then cuts the sheet along its own contour. Dropped under the ground, they drew the shore along the
	// diagonals of the 8 m cells, a staircase (M-2049). Where the ground dips under that level they stay under it.
	const shore = surface.slice();
	for (let row = 0; row < side; row++)
		for (let column = 0; column < side; column++) {
			const at = row * side + column;
			if (kind[at] !== 0) continue;
			let level = 0;
			let count = 0;
			for (let dr = -1; dr <= 1; dr++)
				for (let dc = -1; dc <= 1; dc++) {
					const r = row + dr;
					const c = column + dc;
					if (r < 0 || c < 0 || r >= side || c >= side) continue;
					const near = r * side + c;
					if (kind[near] === 0) continue;
					level += surface[near] as number;
					count++;
				}
			if (!count) continue;
			level /= count;
			if (level <= (surface[at] as number) + sink) shore[at] = level;
		}
	surface.set(shore);
	const sheets: Mesh[] = [];
	for (const wanted of [1, 2, 3] as const) {
		const indices: number[] = [];
		for (let row = 0; row < side - 1; row++)
			for (let column = 0; column < side - 1; column++) {
				const a = row * side + column;
				const corners = [a, a + 1, a + side, a + side + 1];
				const kinds = corners.map((corner) => kind[corner] as number);
				// A cell a river reaches is river; one the lake reaches is lake; one only pools reach is pool.
				const cell = kinds.includes(3)
					? 3
					: kinds.includes(2)
						? 2
						: kinds.includes(1)
							? 1
							: 0;
				if (cell === wanted)
					if (wanted === 3)
						// A river is wound so its normals point up and the sun lights it like the baked river (M-2047).
						// The pools and the lake keep the other winding, lit from below: their colours were tuned that
						// way in M-2000, and lit from above the pools blow out to white.
						indices.push(a, a + 1, a + side, a + 1, a + side + 1, a + side);
					else indices.push(a, a + side, a + 1, a + 1, a + side, a + side + 1);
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
		if (wanted === 3 && river) {
			// The current: brighter towards the edge of the channel (u), flowing north (v) like the baked river.
			const uvs = new Float32Array(side * side * 2);
			for (let at = 0; at < side * side; at++) {
				const across = river[at * 2 + 1] as number;
				uvs[at * 2] =
					0.5 + 0.5 * Math.min(Number.isNaN(across) ? 1 : across / edge, 1);
				uvs[at * 2 + 1] = (originZ + Math.floor(at / side) * step) / length;
			}
			data.uvs = uvs;
		}
		const mesh = new Mesh(
			wanted === 1 ? "salt-pools" : wanted === 2 ? "cold-lake" : "river-water",
			scene,
		);
		data.applyToMesh(mesh);
		mesh.material =
			wanted === 1
				? materials.pool
				: wanted === 2
					? materials.lake
					: materials.river;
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

/** The mist off the cold lake: none by day, thickest from 5 h 30 to 7 h 30, gone by 9 h. */
export function mistShare(hour: number) {
	const rise = Math.min(Math.max((hour - 4.5) / 1, 0), 1);
	const fade = Math.min(Math.max((9 - hour) / 1.5, 0), 1);
	return rise * fade;
}

/**
 * Mist lying on the cold lake at dawn: one soft, patchy sheet a couple of metres over the water that drifts
 * slowly and fades in and out with the hour. Returns the per-frame update, given the game hour.
 */
export function lakeMist(scene: Scene, lake: StillLake) {
	const side = 64;
	const texels = new Uint8Array(side * side * 4);
	for (let row = 0; row < side; row++)
		for (let column = 0; column < side; column++) {
			const u = (column / (side - 1)) * 2 - 1;
			const v = (row / (side - 1)) * 2 - 1;
			// Thin well before the shore, so it never lies on the bank, in drifting banks over the open water.
			const edge = Math.max(0, 1 - Math.hypot(u, v) ** 2) ** 2;
			const banks =
				0.55 +
				0.45 *
					Math.sin(u * 7 + Math.sin(v * 5) * 1.5) *
					Math.sin(v * 6 - Math.sin(u * 4));
			texels.set(
				[236, 240, 242, Math.round(255 * edge * banks)],
				(row * side + column) * 4,
			);
		}
	const texture = RawTexture.CreateRGBATexture(
		texels,
		side,
		side,
		scene,
		true,
		false,
		Texture.TRILINEAR_SAMPLINGMODE,
	);
	texture.hasAlpha = true;
	const material = new StandardMaterial("lake-mist", scene);
	material.diffuseTexture = texture;
	material.useAlphaFromDiffuseTexture = true;
	material.emissiveColor = new Color3(0.62, 0.66, 0.7);
	material.disableLighting = true;
	material.backFaceCulling = false;
	const mesh = CreateGround(
		"lake-mist",
		{ width: lake.radius * 1.5, height: lake.radius * 1.5 },
		scene,
	);
	mesh.position.set(lake.x, lake.level + 1.5, lake.y);
	mesh.material = material;
	mesh.isPickable = false;
	let drift = 0;
	return (hour: number, elapsed = 0) => {
		const share = mistShare(hour);
		mesh.setEnabled(share > 0.01);
		material.alpha = 0.5 * share;
		drift = (drift + elapsed * 0.000004) % 1;
		texture.uOffset = drift;
	};
}
