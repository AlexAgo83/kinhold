import type { Material } from "@babylonjs/core/Materials/material.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { finishScale } from "./bench-off";
import {
	berrySpots,
	bushLook,
	type Fruit,
	flowering,
	fullBerries,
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
 * `width`, the plant is scaled across to that width and centred over the holder.
 */
async function plant(
	scene: Scene,
	holder: TransformNode,
	id: string,
	height: number,
	tint: number,
	width?: number,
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
	const across = width ? width / Math.max(0.01, max.x - min.x) : scale;
	const body = new TransformNode(`${holder.name}-${id}`, scene);
	body.parent = holder;
	body.scaling.set(across, scale, across);
	body.position.y = -min.y * scale;
	if (width) {
		body.position.x = (-(min.x + max.x) / 2) * across;
		body.position.z = (-(min.z + max.z) / 2) * across;
	}
	for (const part of sourceParts) {
		const copy = part.clone(`${holder.name}-${part.name}`, body);
		copy.isVisible = true;
		copy.isPickable = true;
		if (part.material)
			copy.material = tintedMaterial(scene, part.material, tint);
	}
	return {
		radius: width ? width / 2 : Math.max(-min.x, max.x, -min.z, max.z) * scale,
		height,
	};
}

/** Berries per bush: fewer on a lower vegetation setting. */
const berryCount = () =>
	Math.round(fullBerries * (0.35 + 0.65 * finishScale("vegetation")));

/**
 * A berry bush: two crossed Poly Haven ferns, grown from its id (size, turn and tint), with berries hung
 * over its fronds in one merged mesh: red when ripe, green while they grow back, none once picked.
 * The ferns load after the call; `ready` settles when they stand.
 */
export function berryBush(scene: Scene, root: TransformNode) {
	const look = bushLook(root.name);
	const holder = new TransformNode(`${root.name}-shrub`, scene);
	holder.parent = root;
	holder.rotation.y = look.turn;
	holder.scaling.set(look.stretch, 1, look.stretch);
	// The berries need no file: they hang at once, merged into one mesh over the fronds the ferns will spread.
	const berries = Mesh.MergeMeshes(
		berrySpots(look.berries, berryCount()).map((spot, index) => {
			const berry = CreateIcoSphere(
				`${root.name}-berry-${index}`,
				{ radius: 0.055, subdivisions: 1 },
				scene,
			);
			// The crown narrows toward its top: berries follow it, not a cylinder.
			const reach =
				look.radius * spot.out * Math.sin(Math.PI * (0.35 + spot.up * 0.6));
			berry.position.set(
				Math.cos(spot.around) * reach,
				look.height * spot.up * 0.75,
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
	// Two ferns crossed make the bush: a wide low one and a narrower taller one a quarter turn round. The
	// Poly Haven shrubs lie as long flat sprays and read as specks once raised.
	const ready = Promise.all(
		[
			{ width: look.radius * 2, height: look.height * 0.75, turn: 0 },
			{ width: look.radius * 1.5, height: look.height, turn: Math.PI / 2 },
		].map((frond, index) => {
			const spot = new TransformNode(`${root.name}-fern-${index}`, scene);
			spot.parent = holder;
			spot.rotation.y = frond.turn;
			return plant(
				scene,
				spot,
				look.model,
				frond.height,
				look.tint,
				frond.width,
			);
		}),
	)
		.then(() => undefined)
		.catch((error: unknown) => console.warn(`Berry bush ${root.name}`, error));
	return {
		// Low in the fronds, where both ferns cross, so a pick aimed at the marker hits the bush.
		top: new Vector3(0, look.height * 0.25, 0),
		ripe(next: Fruit) {
			fruit = next;
			show();
		},
		ready,
	};
}

/**
 * An herb patch: three or four plants (a fern or a weed, celandines and weeds) grown from its id. Ripe, it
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
			await plant(scene, spot, spec.model, spec.height, look.tint, spec.width);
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
