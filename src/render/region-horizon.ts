import { Constants } from "@babylonjs/core/Engines/constants.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { CoarseField } from "../sim/world/coarse-field";
import { buildFordGround } from "./ford-ground";
import {
	clamp,
	fetchRegionAsset,
	type Region,
	sampleSurface,
} from "./region-terrain";

/** The baked coarse map wins inside its area and fades into the generated one over this margin. */
const pinMargin = 1024;
/** Ground weights (meadow, path, bed) of the generated biomes, in `biomeIds` order. */
const biomeGround = [
	[0.35, 0.15, 0.5],
	[0.15, 0.75, 0.1],
	[0.1, 0.3, 0.6],
	[0.85, 0.1, 0.05],
] as const;

/**
 * Metres from a point to the edge of the baked zone, negative outside it. The zone is the square of the
 * baked detail tiles, not the baked coarse map: that older map spans most of the Broad (about 32 km) and
 * its heights, kept under generated tiles, lifted the horizon up to 127 m over the ground of Thistlewake
 * and sank it 700 m under the massifs of Lanternfell. Beyond the baked tiles the generated coarse field
 * is the ground the tiles are made from.
 */
export function bakedZone(region: Pick<Region, "regionMin" | "regionMax">) {
	const { regionMin: min, regionMax: max } = region;
	return (x: number, z: number) => Math.min(x - min, z - min, max - x, max - z);
}

/**
 * The distant ground of the whole Broad. The generated coarse field comes from the app layer (the
 * render layer may import simulation types only); the baked coarse map wins inside its area.
 */
export async function buildRegionHorizon(
	scene: Scene,
	region: Region,
	generated: CoarseField,
	/** The square the detail tiles cover, baked and generated: the underlay sinks under all of it. */
	detail: { min: number; max: number } = {
		min: region.regionMin,
		max: region.regionMax,
	},
	/** Pin the horizon to the baked coarse map over the baked square; off when the square is generated. */
	pinBaked = true,
) {
	const { world, decodeHeight } = region;
	const baked = new Uint16Array(
		await (await fetchRegionAsset(world.height)).arrayBuffer(),
	);
	const { minX: planMinX, minY: planMinY, cell: step } = generated;
	const planSide = generated.extent;
	const segments = planSide / step;
	const { range } = generated;
	const decodeMade = (value: number) =>
		range.min + value * ((range.max - range.min) / 65535);
	const insideBaked = pinBaked ? bakedZone(region) : () => 0;
	const sample = (column: number, row: number) => {
		const x = planMinX + column * step;
		const z = planMinY + row * step;
		const made = decodeMade(
			generated.heights[row * generated.side + column] ?? 0,
		);
		const inside = insideBaked(x, z);
		if (inside <= 0) return made;
		const index =
			((z - world.origin) / world.cell) * (world.cells + 1) +
			(x - world.origin) / world.cell;
		const t = Math.min(inside / pinMargin, 1);
		return made + (decodeHeight(baked[index] ?? 0) - made) * t;
	};
	const underlay = (column: number, row: number) => {
		const x = planMinX + column * step;
		const z = planMinY + row * step;
		const edge = Math.min(
			x - detail.min,
			z - detail.min,
			detail.max - x,
			detail.max - z,
		);
		return sample(column, row) - world.inset * clamp(edge / step, 0, 1);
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
	const mix = await paintMix(scene, region, generated, insideBaked);
	const mesh = buildFordGround(scene, planSide, height, mix, {
		x: planMinX,
		z: planMinY,
		segments,
		horizon: { repeatEvery: region.tileSize, height: edgeHeight },
	});
	mesh.isPickable = false;
	mesh.freezeWorldMatrix();
	return { mesh, height, edgeHeight };
}

/**
 * The ground mix of the whole plan frame: the baked colour map inside the baked area, the weights of
 * the generated biomes outside it, and a fade between them over the pin margin. Texture rows run
 * opposite to the ground's v coordinate, as in `paintMix` of ford-ground.ts.
 */
async function paintMix(
	scene: Scene,
	region: Region,
	generated: CoarseField,
	insideBaked: (x: number, z: number) => number,
) {
	const { world } = region;
	const bitmap = await createImageBitmap(
		await (await fetchRegionAsset(world.colour)).blob(),
		{ premultiplyAlpha: "none", colorSpaceConversion: "none" },
	);
	const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
	const context = canvas.getContext("2d");
	if (!context) throw new Error("Could not read the coarse colour map");
	context.drawImage(bitmap, 0, 0);
	const colours = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
	const bakedSide = world.cells * world.cell;
	const size = generated.extent / world.cell + 1;
	const pixels = new Uint8Array(size * size * 4);
	const gridSide = generated.side;
	const gridStep = generated.cell;
	for (let v = 0; v < size; v++) {
		for (let u = 0; u < size; u++) {
			const x = generated.minX + (u + 0.5) * world.cell;
			const z = generated.minY + (v + 0.5) * world.cell;
			const made = generatedGround(generated, gridSide, gridStep, x, z);
			const inside = insideBaked(x, z);
			let [r, g, b] = made;
			if (inside > 0) {
				const col = Math.min(
					bitmap.width - 1,
					Math.floor(((x - world.origin) / bakedSide) * bitmap.width),
				);
				const row = Math.min(
					bitmap.height - 1,
					bitmap.height -
						1 -
						Math.floor(((z - world.origin) / bakedSide) * bitmap.height),
				);
				const k = (row * bitmap.width + col) * 4;
				const t = clamp(inside / pinMargin, 0, 1);
				r += ((colours[k] ?? 0) - r) * t;
				g += ((colours[k + 1] ?? 0) - g) * t;
				b += ((colours[k + 2] ?? 0) - b) * t;
			}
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
