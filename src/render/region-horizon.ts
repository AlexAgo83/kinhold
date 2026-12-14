import { Constants } from "@babylonjs/core/Engines/constants.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { CoarseField } from "../sim/world/coarse-field";
import { buildFordGround } from "./ford-ground";
import {
	type CoveredTile,
	coveredCells,
	visibleIndices,
} from "./horizon-cover";
import { clamp, type Region, sampleSurface } from "./region-terrain";

/** Metres the underlay sinks under the detail square, so the detail ground always covers it. */
const inset = 24;
/** Metres a texel of the horizon's ground mix covers. */
const mixCell = 32;
/** Ground weights (meadow, path, bed) of the generated biomes, in `biomeIds` order. */
const biomeGround = [
	[0.35, 0.15, 0.5],
	[0.15, 0.75, 0.1],
	[0.1, 0.3, 0.6],
	[0.85, 0.1, 0.05],
] as const;

/**
 * The distant ground of the whole Broad: the generated coarse field, which comes from the app layer (the
 * render layer may import simulation types only). Until M-2067 a baked coarse map was pinned over the
 * baked square.
 */
export async function buildRegionHorizon(
	scene: Scene,
	region: Region,
	generated: CoarseField,
	/** The square the detail tiles cover: the underlay sinks under all of it. */
	detail: { min: number; max: number } = {
		min: region.regionMin,
		max: region.regionMax,
	},
) {
	const { minX: planMinX, minY: planMinY, cell: step } = generated;
	const planSide = generated.extent;
	const segments = planSide / step;
	const { range } = generated;
	const decodeMade = (value: number) =>
		range.min + value * ((range.max - range.min) / 65535);
	const sample = (column: number, row: number) =>
		decodeMade(generated.heights[row * generated.side + column] ?? 0);
	const underlay = (column: number, row: number) => {
		const x = planMinX + column * step;
		const z = planMinY + row * step;
		const edge = Math.min(
			x - detail.min,
			z - detail.min,
			detail.max - x,
			detail.max - z,
		);
		return sample(column, row) - inset * clamp(edge / step, 0, 1);
	};

	const at = (field: typeof sample) => (x: number, z: number) =>
		sampleSurface(
			(x - planMinX) / step,
			(z - planMinY) / step,
			segments,
			field,
		);
	const height = at(underlay);
	const edgeHeight = at(sample);
	const mix = paintMix(scene, generated);
	const mesh = buildFordGround(scene, planSide, height, mix, {
		x: planMinX,
		z: planMinY,
		segments,
		horizon: { repeatEvery: region.tileSize, height: edgeHeight },
	});
	mesh.isPickable = false;
	mesh.freezeWorldMatrix();
	// The cells a ready detailed tile already draws are left out (horizon-cover.ts): nothing is drawn twice.
	const full = Uint32Array.from(mesh.getIndices() ?? []);
	const grid = { minX: planMinX, minZ: planMinY, step, segments };
	let shown = "";
	return {
		mesh,
		height,
		edgeHeight,
		/** Hides the horizon cells under these ready tiles; again with the tiles that are ready now. */
		cover(tiles: readonly CoveredTile[]) {
			const key = tiles.map((tile) => `${tile.minX},${tile.minZ}`).join(";");
			if (key === shown) return;
			shown = key;
			mesh.updateIndices(visibleIndices(full, coveredCells(grid, tiles)));
		},
	};
}

/**
 * The ground mix of the whole plan frame: the weights of the generated biomes. Texture rows run opposite
 * to the ground's v coordinate, as in `paintMix` of ford-ground.ts.
 */
function paintMix(scene: Scene, generated: CoarseField) {
	const size = generated.extent / mixCell + 1;
	const pixels = new Uint8Array(size * size * 4);
	const gridSide = generated.side;
	const gridStep = generated.cell;
	for (let v = 0; v < size; v++) {
		for (let u = 0; u < size; u++) {
			const x = generated.minX + (u + 0.5) * mixCell;
			const z = generated.minY + (v + 0.5) * mixCell;
			const [r, g, b] = generatedGround(generated, gridSide, gridStep, x, z);
			pixels.set(
				[Math.round(r), Math.round(g), Math.round(b), 255],
				((size - 1 - v) * size + u) * 4,
			);
		}
	}
	const mixMap = RawTexture.CreateRGBATexture(
		pixels,
		size,
		size,
		scene,
		true,
		false,
		Texture.TRILINEAR_SAMPLINGMODE,
		Constants.TEXTURETYPE_UNSIGNED_BYTE,
	);
	mixMap.wrapU = Texture.CLAMP_ADDRESSMODE;
	mixMap.wrapV = Texture.CLAMP_ADDRESSMODE;
	return mixMap;
}

/** The generated ground weights (0 to 255 each) at a point, bilinear on the coarse grid. */
function generatedGround(
	field: CoarseField,
	side: number,
	gridStep: number,
	x: number,
	z: number,
): [number, number, number] {
	const gx = clamp((x - field.minX) / gridStep, 0, side - 1.0001);
	const gz = clamp((z - field.minY) / gridStep, 0, side - 1.0001);
	const ix = Math.floor(gx);
	const iz = Math.floor(gz);
	const fx = gx - ix;
	const fz = gz - iz;
	const out: [number, number, number] = [0, 0, 0];
	for (const [dx, dz, weight] of [
		[0, 0, (1 - fx) * (1 - fz)],
		[1, 0, fx * (1 - fz)],
		[0, 1, (1 - fx) * fz],
		[1, 1, fx * fz],
	] as const) {
		const base = ((iz + dz) * side + ix + dx) * 4;
		for (let biome = 0; biome < 4; biome++) {
			const w = ((field.weights[base + biome] ?? 0) / 255) * weight;
			const ground = biomeGround[biome] as readonly [number, number, number];
			out[0] += 255 * w * ground[0];
			out[1] += 255 * w * ground[1];
			out[2] += 255 * w * ground[2];
		}
	}
	return out;
}
