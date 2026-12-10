// The generated side of the World tab: the coarse field of a seed computed in slices, pinned to the baked
// map the way the distant horizon is, and painted as height or biome images.

import type { Region } from "../render/region-terrain";
import {
	biomeWeightsAt,
	coarseCell,
	coarseHeightAt,
	encodeHeight,
	type HeightRange,
	pinHeight,
} from "../sim/world/coarse-field";
import {
	type BiomeId,
	biomeIds,
	planMaxX,
	planMinX,
	planMinY,
} from "../sim/world/world-plan";
import { relief } from "./world-map";

/** The metres a stored height covers here: wide enough for the generated and the baked heights. */
export const fieldRange: HeightRange = { min: -200, max: 600 };
/** The baked map wins inside its area and fades into the generated one over this margin (as the horizon does). */
export const pinMargin = 1024;
export const planExtent = planMaxX - planMinX;

export type Field = {
	seed: number;
	/** 4 for the 128 m preview, 1 for the full 32 m field. */
	stride: number;
	side: number;
	/** Metres between two samples. */
	cell: number;
	metres: Float32Array;
	/** Four weights per sample (`biomeIds` order), each a byte. */
	weights: Uint8Array;
};

export type Slicing = {
	/** Stop a stale job. */
	stop: () => boolean;
	progress: (fraction: number) => void;
	now: () => number;
	pause: () => Promise<void>;
	/** How long a slice may run before it yields, in ms. */
	budget: number;
};

const defaultSlicing = (
	stop: () => boolean,
	progress: (fraction: number) => void,
): Slicing => ({
	stop,
	progress,
	now: () => performance.now(),
	pause: () => new Promise((resolve) => setTimeout(resolve, 0)),
	budget: 24,
});

/**
 * One coarse field of a seed, computed row by row with the same functions as `generateCoarseField`, in slices
 * so the page stays responsive. Returns undefined when `stop` says the job is stale.
 */
export async function computeField(
	seed: number,
	stride: number,
	slicing: Slicing,
): Promise<Field | undefined> {
	const side = planExtent / coarseCell / stride + 1;
	const cell = coarseCell * stride;
	const metres = new Float32Array(side * side);
	const weights = new Uint8Array(side * side * 4);
	let sliceStart = slicing.now();
	for (let row = 0; row < side; row++) {
		const y = planMinY + row * cell;
		for (let column = 0; column < side; column++) {
			const x = planMinX + column * cell;
			const blend = biomeWeightsAt(seed, x, y);
			const index = row * side + column;
			metres[index] = coarseHeightAt(seed, x, y, blend);
			for (let k = 0; k < 4; k++)
				weights[index * 4 + k] = Math.floor((blend[k] as number) * 255 + 0.5);
		}
		if (slicing.now() - sliceStart >= slicing.budget) {
			slicing.progress((row + 1) / side);
			await slicing.pause();
			if (slicing.stop()) return undefined;
			sliceStart = slicing.now();
		}
	}
	slicing.progress(1);
	return { seed, stride, side, cell, metres, weights };
}

/** The preview then the full field; `publish` gets each as soon as it exists. */
export async function computeFields(
	seed: number,
	stop: () => boolean,
	progress: (fraction: number) => void,
	publish: (field: Field) => void,
): Promise<void> {
	for (const stride of [4, 1]) {
		const field = await computeField(
			seed,
			stride,
			defaultSlicing(stop, (fraction) =>
				progress(stride === 4 ? fraction * 0.1 : 0.1 + fraction * 0.9),
			),
		);
		if (!field) return;
		publish(field);
	}
}

/** The baked coarse map as the tab reads it: metres at plan-frame coordinates. */
export type Baked = {
	origin: number;
	extent: number;
	heightAt: (x: number, y: number) => number | undefined;
};

/** The baked coarse map of a loaded region as plan-frame metres. */
export function bakedMapOf(region: Region, data: Uint16Array): Baked {
	const { world } = region;
	const count = world.cells + 1;
	return {
		origin: world.origin,
		extent: world.cells * world.cell,
		heightAt(x, y) {
			const column = Math.round((x - world.origin) / world.cell);
			const line = Math.round((y - world.origin) / world.cell);
			if (column < 0 || line < 0 || column >= count || line >= count)
				return undefined;
			return region.decodeHeight(data[line * count + column] ?? 0);
		},
	};
}

/** The pinned height of a generated value at a point: the baked map wins inside its area and fades out over the margin. */
export function pinnedMetres(
	generated: number,
	x: number,
	y: number,
	baked: Baked | undefined,
) {
	if (!baked) return generated;
	const inside = Math.min(
		x - baked.origin,
		y - baked.origin,
		baked.origin + baked.extent - x,
		baked.origin + baked.extent - y,
	);
	const made = inside > 0 ? baked.heightAt(x, y) : undefined;
	return made === undefined
		? generated
		: pinHeight(generated, made, inside, pinMargin);
}

/** The pinned height in metres at a point, from the nearest sample of a field. */
export function pinnedMetresAt(
	field: Field,
	x: number,
	y: number,
	baked: Baked | undefined,
) {
	const column = Math.round((x - planMinX) / field.cell);
	const row = Math.round((y - planMinY) / field.cell);
	if (column < 0 || row < 0 || column >= field.side || row >= field.side)
		return undefined;
	return pinnedMetres(
		field.metres[row * field.side + column] ?? 0,
		x,
		y,
		baked,
	);
}

/** The heights of a field as 16-bit values over `fieldRange`, the baked map pinned in when it is given. */
export function pinnedHeights(field: Field, baked: Baked | undefined) {
	const heights = new Uint16Array(field.side * field.side);
	for (let row = 0; row < field.side; row++) {
		const y = planMinY + row * field.cell;
		for (let column = 0; column < field.side; column++) {
			const index = row * field.side + column;
			heights[index] = encodeHeight(
				pinnedMetres(
					field.metres[index] ?? 0,
					planMinX + column * field.cell,
					y,
					baked,
				),
				fieldRange,
			);
		}
	}
	return heights;
}

/** The shaded relief of a field, as RGBA bytes north up. */
export function heightPixels(
	field: Field,
	baked: Baked | undefined,
	dusk: boolean,
) {
	return relief(
		pinnedHeights(field, baked),
		field.side,
		fieldRange.max - fieldRange.min,
		field.cell,
		dusk,
	);
}

/** One flat colour per biome, day and dusk. */
export const biomeColours: Record<
	BiomeId,
	{ day: readonly number[]; dusk: readonly number[] }
> = {
	lanternfell: { day: [112, 146, 170], dusk: [64, 88, 112] },
	saltmeadow: { day: [236, 226, 190], dusk: [140, 138, 126] },
	"ochre-steps": { day: [196, 116, 54], dusk: [122, 66, 34] },
	thistlewake: { day: [112, 156, 72], dusk: [58, 92, 54] },
};

/** The biome weights of a field blended into colours, as RGBA bytes north up (image line 0 is the northern row). */
export function biomePixels(field: Field, dusk: boolean) {
	const count = field.side;
	const pixels = new Uint8ClampedArray(new ArrayBuffer(count * count * 4));
	for (let line = 0; line < count; line++) {
		const row = count - 1 - line;
		for (let column = 0; column < count; column++) {
			const source = (row * count + column) * 4;
			const offset = (line * count + column) * 4;
			let red = 0;
			let green = 0;
			let blue = 0;
			let total = 0;
			for (let k = 0; k < biomeIds.length; k++) {
				const weight = field.weights[source + k] ?? 0;
				const colour = biomeColours[biomeIds[k] as BiomeId][
					dusk ? "dusk" : "day"
				] as readonly number[];
				red += weight * (colour[0] ?? 0);
				green += weight * (colour[1] ?? 0);
				blue += weight * (colour[2] ?? 0);
				total += weight;
			}
			const scale = total > 0 ? 1 / total : 0;
			pixels[offset] = red * scale;
			pixels[offset + 1] = green * scale;
			pixels[offset + 2] = blue * scale;
			pixels[offset + 3] = 255;
		}
	}
	return pixels;
}

/** The dominant biome of a point of the field, nearest sample. */
export function dominantBiome(field: Field, x: number, y: number) {
	const column = Math.round((x - planMinX) / field.cell);
	const row = Math.round((y - planMinY) / field.cell);
	if (column < 0 || row < 0 || column >= field.side || row >= field.side)
		return undefined;
	const source = (row * field.side + column) * 4;
	let best = 0;
	for (let k = 1; k < biomeIds.length; k++)
		if ((field.weights[source + k] ?? 0) > (field.weights[source + best] ?? 0))
			best = k;
	return biomeIds[best];
}

export type SurfaceKind = "height" | "biomes";

/**
 * The fields of the seeds the tab wants, computed in the background, and the images painted from them.
 * `wanted` says which seeds are in use now (a job for any other seed stops); `changed` asks for a redraw.
 */
export function fieldStore(wanted: () => number[], changed: () => void) {
	const fields = new Map<number, Field>();
	const running = new Map<number, number>();
	const surfaces = new Map<string, HTMLCanvasElement>();

	/** Start the sliced computation of every wanted seed that has no full field yet. */
	function ensure() {
		for (const key of [...fields.keys()])
			if (!wanted().includes(key) && fields.size > 3) fields.delete(key);
		for (const key of wanted()) {
			if (fields.get(key)?.stride === 1 || running.has(key)) continue;
			running.set(key, 0);
			void computeFields(
				key,
				() => !wanted().includes(key),
				(fraction) => {
					running.set(key, fraction);
					changed();
				},
				(field) => {
					fields.set(key, field);
					for (const name of [...surfaces.keys()])
						if (name.startsWith(`${key}|`)) surfaces.delete(name);
					changed();
				},
			).finally(() => {
				running.delete(key);
				ensure();
				changed();
			});
		}
	}

	/** The image of a field, painted once per seed, resolution, layer, theme and pin state. */
	function surfaceFor(
		field: Field,
		kind: SurfaceKind,
		dusk: boolean,
		baked: Baked | undefined,
	) {
		const name = `${field.seed}|${field.stride}|${kind}|${dusk}|${baked ? "p" : "g"}`;
		const known = surfaces.get(name);
		if (known) return known;
		const surface = document.createElement("canvas");
		surface.width = field.side;
		surface.height = field.side;
		const context = surface.getContext("2d");
		if (!context) return undefined;
		const pixels =
			kind === "biomes"
				? biomePixels(field, dusk)
				: heightPixels(field, baked, dusk);
		context.putImageData(new ImageData(pixels, field.side, field.side), 0, 0);
		if (surfaces.size > 12) surfaces.clear();
		surfaces.set(name, surface);
		return surface;
	}

	return {
		fields,
		running,
		ensure,
		surfaceFor,
		clearSurfaces: () => surfaces.clear(),
	};
}
