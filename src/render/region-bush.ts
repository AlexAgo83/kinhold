import type { Material } from "@babylonjs/core/Materials/material.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { finishScale } from "./bench-off";
import {
	berrySpots,
	bushLook,
	type Fruit,
	flowering,
	herbLook,
	tints,
} from "./bush-variation";
import { swayWithWind } from "./flora-sway";
import { loadParts } from "./ford-flora";
import { fordMaterial } from "./ford-pawns";

/** Each flora file is loaded once per scene; every bush clones its hidden parts, sharing the geometry. */
const sources = new WeakMap<Scene, Map<string, Promise<Mesh[]>>>();
async function parts(scene: Scene, id: string) {
	const loaded = sources.get(scene) ?? new Map<string, Promise<Mesh[]>>();
	sources.set(scene, loaded);
	const cached = loaded.get(id);
	// The studio disposes an object's container, sources included: load them again after that.
	if (cached && !(await cached).some((part) => part.isDisposed()))
		return cached;
	const fresh = loadParts(scene, id);
	loaded.set(id, fresh);
	return fresh;
}

/** A tinted copy of a plant's material, shared by every bush of that plant and tint; it bends with the wind. */
const tinted = new WeakMap<Scene, Map<string, Material>>();
function tintedMaterial(scene: Scene, material: Material, tint: number) {
	const cache = tinted.get(scene) ?? new Map<string, Material>();
	tinted.set(scene, cache);
	const key = `${material.uniqueId}-${tint}`;
	let copy = cache.get(key);
	if (!copy) {
		copy = material.clone(`${material.name}-tint-${tint}`) ?? material;
		const colour = (copy as Material & { albedoColor?: Color3 }).albedoColor;
		if (colour)
			colour.multiplyInPlace(Color3.FromHexString(tints[tint] ?? "#ffffff"));
		// Mipmapped leaf alpha thins out with distance: a lower cut-out keeps a bush a bush, not a few specks.
		(copy as Material & { alphaCutOff?: number }).alphaCutOff = 0.2;
		swayWithWind([copy], false);
		cache.set(key, copy);
	}
	return copy;
}

/**
 * Clones a plant under `holder`, scaled to `height` and set on the ground; returns its scaled bounds. With
 * `length`, the plant is stretched to that length along x and starts at the holder's origin: one spoke of a bush.
 */
async function plant(
	scene: Scene,
	holder: TransformNode,
	id: string,
	height: number,
	tint: number,
	length?: number,
) {
	const sourceParts = await parts(scene, id);
	let min = new Vector3(Infinity, Infinity, Infinity);
	let max = new Vector3(-Infinity, -Infinity, -Infinity);
	for (const part of sourceParts) {
		const box = part.getBoundingInfo().boundingBox;
		min = Vector3.Minimize(min, box.minimum);
		max = Vector3.Maximize(max, box.maximum);
	}
	const scale = height / Math.max(0.01, max.y - min.y);
	const across = length ? length / Math.max(0.01, max.x - min.x) : scale;
	const body = new TransformNode(`${holder.name}-${id}`, scene);
	body.parent = holder;
	body.scaling.set(across, scale, across);
	body.position.y = -min.y * scale;
	if (length) body.position.x = -min.x * across - length * 0.15;
	for (const part of sourceParts) {
		const copy = part.clone(`${holder.name}-${part.name}`, body);
		copy.isVisible = true;
		copy.isPickable = true;
		if (part.material)
			copy.material = tintedMaterial(scene, part.material, tint);
	}
	return {
		radius: length ?? Math.max(-min.x, max.x, -min.z, max.z) * scale,
		height,
	};
}

/** Sprays per bush, round its stem. */
const bushSpokes = 4;

/** Berries per bush: fewer on a lower vegetation setting. */
const berryCount = () =>
	Math.round(20 * (0.35 + 0.65 * finishScale("vegetation")));

/**
 * A berry bush: one of the Poly Haven shrubs, grown from its id (shape, size, turn and tint), with berries
 * hung over its outer leaves as thin instances: red when ripe, green while they grow back, none once picked.
 * The shrub loads after the call; `ready` settles when it stands.
 */
export function berryBush(scene: Scene, root: TransformNode) {
	const look = bushLook(root.name);
	const holder = new TransformNode(`${root.name}-shrub`, scene);
	holder.parent = root;
	holder.rotation.y = look.turn;
	holder.scaling.set(look.stretch, 1, look.stretch);
	// The berries need no file: they hang at once, merged into one mesh over the crown the sprays will fill.
	const berries = Mesh.MergeMeshes(
		berrySpots(look.berries, berryCount()).map((spot, index) => {
			const berry = CreateSphere(
				`${root.name}-berry-${index}`,
				{ diameter: 0.11, segments: 4 },
				scene,
			);
			// The crown narrows toward its top: berries follow it, not a cylinder.
			const reach =
				look.radius * spot.out * Math.sin(Math.PI * (0.35 + spot.up * 0.6));
			berry.position.set(
				Math.cos(spot.around) * reach,
				look.height * spot.up,
				Math.sin(spot.around) * reach,
			);
			return berry;
		}),
		true,
	);
	if (berries) {
		berries.name = `${root.name}-berries`;
		berries.parent = holder;
		berries.isPickable = false;
	}
	const red = fordMaterial(scene, "bush-berries", "#a3252f", false);
	const green = fordMaterial(scene, "bush-berries-green", "#7d9a3e", false);
	let fruit: Fruit = "ripe";
	const show = () => {
		berries?.setEnabled(fruit !== "bare");
		if (berries) berries.material = fruit === "unripe" ? green : red;
	};
	show();
	// The Poly Haven shrubs are long low sprays, not round bushes: a ring of them, raised from the stem like
	// spokes of an open umbrella, makes the dome. Each spray is a little under half the bush's height, and its
	// tilt lifts its tip to the top of the crown.
	const length = look.radius * 1.3;
	const spray = look.height * 0.45;
	const tilt = Math.asin(Math.min(0.9, (look.height - spray) / length));
	const ready = Promise.all(
		Array.from({ length: bushSpokes }, (_, index) => {
			const spoke = new TransformNode(`${root.name}-spoke-${index}`, scene);
			spoke.parent = holder;
			spoke.rotation.set(0, (index * Math.PI * 2) / bushSpokes, tilt);
			return plant(scene, spoke, look.model, spray, look.tint, length);
		}),
	)
		.then(() => undefined)
		.catch((error: unknown) => console.warn(`Berry bush ${root.name}`, error));
	return {
		// Low in the foliage, where the sprays cross over the stem, so a pick aimed at the marker hits the bush:
		// the dome is open at its top.
		top: new Vector3(0, look.height * 0.25, 0),
		ripe(next: Fruit) {
			fruit = next;
			show();
		},
		ready,
	};
}

/**
 * An herb patch: four to six plants (fern or nettle, flowering stems and weeds) grown from its id. Ripe, it
 * flowers; growing back, it is shorter without flowers; picked, it is cut down to stubble.
 */
export function herbPatch(scene: Scene, root: TransformNode) {
	const look = herbLook(root.name);
	const holder = new TransformNode(`${root.name}-herbs`, scene);
	holder.parent = root;
	const flowers: TransformNode[] = [];
	let fruit: Fruit = "ripe";
	const show = () => {
		holder.scaling.y = fruit === "ripe" ? 1 : fruit === "unripe" ? 0.7 : 0.3;
		for (const stem of flowers) stem.setEnabled(fruit === "ripe");
	};
	const ready = Promise.all(
		look.plants.map(async (spec, index) => {
			const spot = new TransformNode(`${root.name}-herb-${index}`, scene);
			spot.parent = holder;
			spot.position.set(spec.x, 0, spec.z);
			spot.rotation.y = spec.turn;
			if (flowering(spec.model)) flowers.push(spot);
			await plant(scene, spot, spec.model, spec.height, look.tint);
		}),
	)
		.then(show)
		.catch((error: unknown) => console.warn(`Herb patch ${root.name}`, error));
	show();
	return {
		// Inside the plants, so a pick aimed at the marker hits the patch.
		top: new Vector3(0, 0.2, 0),
		ripe(next: Fruit) {
			fruit = next;
			show();
		},
		ready,
	};
}
