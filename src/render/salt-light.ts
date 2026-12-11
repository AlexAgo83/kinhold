import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { saltScale, saltTint } from "./salt-tint";

/**
 * Salt ground that follows the light. A ground patch bakes its salt into its vertex colours, with a blue lift made
 * for the warm light of noon (see salt-tint.ts); under the cool light of night the same lift paints the salt blue. So
 * a patch that carries salt registers here, and when the light cools or warms the blue of those vertices is
 * rewritten, a few patches a frame so no frame pays for them all. A patch built later starts from the scale now.
 */
type Salted = {
	mesh: Mesh;
	colours: Float32Array;
	/** For each salted vertex: where its blue sits in the colour array, the blue of the ground chain, the alpha byte. */
	vertices: { at: number; chain: number; alpha: number }[];
	scale: number;
};

/** Patches rewritten in a frame at most. */
const perFrame = 2;
/** The scale changes less than this are not worth a rewrite. */
const step = 0.02;

const patches = new Set<Salted>();
let current = 1;
let applied = 1;

const paint = (patch: Salted, scale: number) => {
	for (const { at, chain, alpha } of patch.vertices)
		patch.colours[at] = chain * (saltTint(alpha, scale)[2] ?? 1);
	patch.scale = scale;
	patch.mesh.updateVerticesData(VertexBuffer.ColorKind, patch.colours);
};

/** The scale of the noon blue lift now: a patch is built with it. */
export const saltScaleNow = () => current;

/** Registers a freshly built patch, its colours already made at the scale now. */
export function trackSalt(
	mesh: Mesh,
	colours: Float32Array,
	vertices: Salted["vertices"],
) {
	const patch: Salted = { mesh, colours, vertices, scale: current };
	patches.add(patch);
	mesh.onDisposeObservable.addOnce(() => patches.delete(patch));
}

/** Follows the light: `cooling` is groundCooling(hour). Call it every frame; it rewrites a couple of patches at most. */
export function followLight(cooling: number) {
	const wanted = saltScale(cooling);
	if (Math.abs(wanted - applied) >= step) {
		current = wanted;
		applied = wanted;
	}
	let budget = perFrame;
	for (const patch of patches) {
		if (budget === 0) break;
		if (Math.abs(patch.scale - current) < step) continue;
		paint(patch, current);
		budget--;
	}
}
