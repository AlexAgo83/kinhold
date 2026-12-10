import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";

/**
 * Hair colours as they look at mid tone: blacks, browns, reds, blondes, then greys and whites. The six the
 * game offered before come first in their families (see the creator's palette, which must match).
 */
export const hairPalette = [
	"#141110",
	"#1f1814",
	"#38281d",
	"#513a2a",
	"#5a4230",
	"#6b4a33",
	"#7d5a3c",
	"#8f6b48",
	"#6c4128",
	"#7a3318",
	"#9a4a22",
	"#b5602e",
	"#815835",
	"#a4784a",
	"#c49a62",
	"#d8b880",
	"#e6d2a6",
	"#79583f",
	"#5e5a56",
	"#85807a",
	"#a8a39c",
	"#c9c5bf",
	"#e4e1dc",
] as const;

/** Iris colours at mid tone; without one, the eyes keep the painted brown. */
export const eyePalette = [
	"#2e1d12",
	"#674a2e",
	"#8a6a2e",
	"#a87a2a",
	"#5d8a4a",
	"#6f8570",
	"#4a7bb0",
	"#7aa5cf",
	"#8a949c",
	"#3a3634",
] as const;

/**
 * Skin tones as they show in daylight, from very pale to very deep, each step cool, neutral and warm
 * (the two deepest cool and warm). The creator's palette must match.
 */
export const skinPalette = [
	"#f3dcd4",
	"#f2dccb",
	"#f1dcc0",
	"#e9c5b5",
	"#e8c4a6",
	"#e6c597",
	"#d9a996",
	"#d6aa88",
	"#d4ac7c",
	"#c08d7a",
	"#bf8f6c",
	"#bf9160",
	"#a06a5c",
	"#a1704f",
	"#a27547",
	"#7d4d43",
	"#7e5139",
	"#805730",
	"#4a2d28",
	"#4a2e1f",
] as const;

/** The skin textures as made show this colour in daylight; a tone is drawn as its ratio to it. */
const MADE_SKIN = [0xe2, 0xb8, 0x9a] as const;

/**
 * The albedo multiplier that gives the skin textures a tone, none without one. The tones are sRGB and
 * the multiplier applies in linear light, hence the 2.2 power. Kept between the bounds measured on the
 * textures: brighter clips the lit cheeks, darker leaves the painted detail under the shading.
 */
export function skinMultiplier(hex: string | undefined) {
	const target = hex ? channels(hex) : undefined;
	return MADE_SKIN.map((base, c) =>
		target
			? Math.max(0.025, Math.min(2.2, ((target[c] ?? base) / base) ** 2.2))
			: 1,
	);
}

/** The hair as the figure files bake it: a grey strand texture times one mid brown, which this colour shows. */
const BAKED_HAIR = [0x5a, 0x3d, 0x2a] as const;
/**
 * The preview's sky light cools pale hair: measured on GPU captures, white came out blue-grey and
 * platinum khaki, so green and blue are taken down a little before the colour becomes a multiplier.
 */
const WARMTH = [1, 0.92, 0.87] as const;
/** Albedo multipliers stay within these: darker loses the strands, brighter washes them out. */
const MULTIPLIER = [0.04, 40] as const;

const channels = (hex: string) =>
	/^#[0-9a-f]{6}$/i.test(hex)
		? [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
		: undefined;

/**
 * The albedo multiplier that turns the baked brown into a hair colour. The texture and the target are
 * sRGB while the multiplier applies in linear light, hence the 2.2 power.
 */
export function hairMultiplier(hex: string | undefined) {
	const target = hex ? channels(hex) : undefined;
	return BAKED_HAIR.map((base, c) =>
		Math.max(
			MULTIPLIER[0],
			Math.min(
				MULTIPLIER[1],
				(target ? ((target[c] ?? base) * (WARMTH[c] ?? 1)) / base : 1) ** 2.2,
			),
		),
	);
}

/** Body hair in RGB 0-255: the hair colour, a little darker for the finer strands; the baked brown without one. */
export function bodyHairColour(hex: string | undefined) {
	return ((hex && channels(hex)) || [...BAKED_HAIR]).map(
		(value) => value * 0.8,
	);
}

const smooth = (a: number, b: number, t: number) => {
	const c = Math.max(0, Math.min(1, (t - a) / (b - a)));
	return c * c * (3 - 2 * c);
};
const luminance = (r: number, g: number, b: number) =>
	(0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/**
 * Repaints the iris of an eye texture (RGBA rows) in a new colour and keeps its painted shading: the
 * pupil, the highlight and the white stay. The iris is found around the pupil, the darkest pixels of
 * the middle of the texture, and told from the white by its saturation.
 */
export function recolourIris(
	source: ArrayLike<number>,
	width: number,
	height: number,
	hex: string,
) {
	const target = channels(hex);
	const out = Uint8Array.from(source);
	if (!target) return out;
	let sx = 0;
	let sy = 0;
	let dark = 0;
	for (let y = height >> 2; y < (3 * height) >> 2; y++)
		for (let x = width >> 2; x < (3 * width) >> 2; x++) {
			const i = 4 * (y * width + x);
			if (
				luminance(source[i] ?? 0, source[i + 1] ?? 0, source[i + 2] ?? 0) < 0.12
			) {
				sx += x;
				sy += y;
				dark++;
			}
		}
	if (!dark) return out;
	const cx = sx / dark;
	const cy = sy / dark;
	// Measured on the packs' eye texture: the iris spans 9.4% of its width around the pupil.
	const radius = 0.094 * width;
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			const distance = Math.hypot(x - cx, y - cy);
			if (distance > radius) continue;
			const i = 4 * (y * width + x);
			const r = source[i] ?? 0;
			const g = source[i + 1] ?? 0;
			const b = source[i + 2] ?? 0;
			const high = Math.max(r, g, b);
			const saturation = high ? (high - Math.min(r, g, b)) / high : 0;
			const weight =
				smooth(0.25, 0.45, saturation) *
				(1 - smooth(radius * 0.8, radius, distance));
			// The iris's mid tone has a luminance near 0.3: it takes the target colour, darker and lighter around it.
			const shade = luminance(r, g, b) / 0.3;
			for (let c = 0; c < 3; c++)
				out[i + c] = Math.round(
					(source[i + c] ?? 0) * (1 - weight) +
						Math.min(255, (target[c] ?? 0) * shade) * weight,
				);
		}
	return out;
}

type EyeMaterial = { albedoTexture: BaseTexture | null };
/** Each eye material's painted texture, to come back to, and the repainted ones by scene and colour. */
const painted = new WeakMap<EyeMaterial, BaseTexture>();
const repainted = new WeakMap<Scene, Map<string, Promise<BaseTexture>>>();
/** The colour last asked for each material: a slower repaint must not override a later choice. */
const wanted = new WeakMap<EyeMaterial, string>();

async function repaint(texture: BaseTexture, hex: string, scene: Scene) {
	await new Promise<void>((resolve) =>
		Texture.WhenAllReady([texture], resolve),
	);
	const { width, height } = texture.getSize();
	const pixels = await texture.readPixels();
	if (!pixels) return texture;
	const data = recolourIris(
		new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength),
		width,
		height,
		hex,
	);
	// The same row order as read, so the eye's UVs land where they did.
	return RawTexture.CreateRGBATexture(data, width, height, scene, true, false);
}

/** Gives the eyes an iris colour, or back the painted one. The figure must own its eye materials. */
export function tintEyes(meshes: readonly Mesh[], hex: string | undefined) {
	for (const mesh of meshes) {
		const material = mesh.material as EyeMaterial | null;
		if (!material || !("albedoTexture" in material)) continue;
		const original = painted.get(material) ?? material.albedoTexture;
		if (!original) continue;
		painted.set(material, original);
		if (!hex || !channels(hex)) {
			wanted.delete(material);
			material.albedoTexture = original;
			continue;
		}
		wanted.set(material, hex);
		const scene = mesh.getScene();
		const cache =
			repainted.get(scene) ?? new Map<string, Promise<BaseTexture>>();
		repainted.set(scene, cache);
		const key = `${original.uniqueId}:${hex}`;
		let texture = cache.get(key);
		if (!texture) {
			texture = repaint(original, hex, scene);
			cache.set(key, texture);
		}
		void texture.then((ready) => {
			if (wanted.get(material) === hex) material.albedoTexture = ready;
		});
	}
}
