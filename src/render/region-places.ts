import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Matrix } from "@babylonjs/core/Maths/math.vector.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { PieceKind, Place } from "../sim/history/places";

/** Colours of what places are made of: wattle and daub, thatch, timber, stone, a hearth's blackened ring. */
const colours: Record<PieceKind, [number, number, number]> = {
	wall: [0.62, 0.55, 0.45],
	roof: [0.72, 0.62, 0.34],
	post: [0.45, 0.34, 0.22],
	stone: [0.56, 0.56, 0.52],
	hearth: [0.3, 0.28, 0.27],
	stele: [0.62, 0.62, 0.58],
};
const moss: [number, number, number] = [0.3, 0.42, 0.2];
/** How high a hut's walls stand, where its roof sits. */
const wallTop = 2.2;
/** Water deeper than this (metres) takes no building. */
const shallow = 0.3;

/**
 * The places of the history on the field (docs/design/world-history-places.md): every piece is an instance of one unit
 * box per kind and weathering step, so the whole lot costs a handful of draw calls. `show` takes the places near the
 * player; places that are no longer in the list are taken down, new ones put up.
 */
export function regionPlaces(
	scene: Scene,
	height: (x: number, z: number) => number,
	depth: (x: number, z: number) => number,
) {
	const sources = new Map<string, Mesh>();
	/** A standing place: its boxes with where each stands, and how many checks in a row found the ground unchanged. */
	type Standing = {
		boxes: { instance: InstancedMesh; x: number; z: number; lift: number }[];
		steady: number;
	};
	const standing = new Map<string, Standing>();
	let frames = 0;

	/** One unit box standing on its base, for a kind at one of three weathering steps. */
	function source(kind: PieceKind, step: number) {
		const key = `${kind}:${step}`;
		let mesh = sources.get(key);
		if (!mesh) {
			mesh = CreateBox(`place ${key}`, { size: 1 }, scene);
			mesh.bakeTransformIntoVertices(Matrix.Translation(0, 0.5, 0));
			const material = new StandardMaterial(`place ${key}`, scene);
			const base = colours[kind];
			const mix = step * 0.3;
			material.diffuseColor = new Color3(
				base[0] * (1 - mix) + moss[0] * mix,
				base[1] * (1 - mix) + moss[1] * mix,
				base[2] * (1 - mix) + moss[2] * mix,
			);
			material.specularColor = Color3.Black();
			material.emissiveColor = material.diffuseColor.scale(0.6);
			material.freeze();
			mesh.material = material;
			mesh.isPickable = false;
			mesh.isVisible = false;
			sources.set(key, mesh);
		}
		return mesh;
	}

	function raise(place: Place) {
		const made: Standing["boxes"] = [];
		for (const piece of place.pieces) {
			const x = place.at.x + piece.x;
			const z = place.at.y + piece.y;
			const step = piece.age < 0.34 ? 0 : piece.age < 0.67 ? 1 : 2;
			const instance = source(piece.kind, step).createInstance(
				`${place.id} ${made.length}`,
			);
			const lift = piece.kind === "roof" ? wallTop + 0.2 : 0;
			instance.position.set(x, height(x, z) + lift, z);
			instance.scaling.set(piece.w, piece.h, piece.d);
			instance.rotation.set(piece.lean, -piece.turn, 0);
			instance.isPickable = false;
			instance.setEnabled(depth(x, z) <= shallow);
			made.push({ instance, x, z, lift });
		}
		// DEBUG: one big red marker over the centre.
		const marker = CreateBox(`marker ${place.id}`, { size: 6 }, scene);
		const red = new StandardMaterial(`marker ${place.id}`, scene);
		red.emissiveColor = new Color3(1, 0, 0);
		marker.material = red;
		marker.position.set(place.at.x, height(place.at.x, place.at.y) + 8, place.at.y);
		marker.isPickable = false;
		standing.set(place.id, { boxes: made, steady: 0 });
	}

	return {
		show(places: readonly Place[]) {
			const wanted = new Set(places.map(({ id }) => id));
			for (const [id, place] of standing)
				if (!wanted.has(id)) {
					for (const { instance } of place.boxes) instance.dispose();
					standing.delete(id);
				}
			for (const place of places) if (!standing.has(place.id)) raise(place);
			// The ground streams in after a place is raised: seat every box on it again until the heights stop moving.
			if (++frames % 15 === 0)
				for (const place of standing.values()) {
					if (place.steady >= 3) continue;
					let moved = false;
					for (const box of place.boxes) {
						const y = height(box.x, box.z) + box.lift;
						if (Math.abs(y - box.instance.position.y) > 0.02) {
							box.instance.position.y = y;
							moved = true;
						}
						// Never on water: a box that stands in it is put away, one the ground uncovers comes back.
						const dry = depth(box.x, box.z) <= shallow;
						if (dry !== box.instance.isEnabled()) {
							box.instance.setEnabled(dry);
							moved = true;
						}
					}
					place.steady = moved ? 0 : place.steady + 1;
				}
		},
		/** A look at the boxes for a capture to log: how many, how many dry, and a few with the ground under them. */
		look: () => {
			const all = [...standing.values()].flatMap((place) => place.boxes);
			return {
				total: all.length,
				dry: all.filter((b) => b.instance.isEnabled()).length,
				sample: all
					.filter((_, i) => i % Math.max(1, Math.floor(all.length / 6)) === 0)
					.map((b) => ({
						x: Math.round(b.x),
						z: Math.round(b.z),
						y: Math.round(b.instance.position.y * 10) / 10,
						ground: Math.round(height(b.x, b.z) * 10) / 10,
						depth: Math.round(depth(b.x, b.z) * 100) / 100,
						on: b.instance.isEnabled(),
					})),
			};
		},
		/** How many pieces are standing now, for the captures and tests. */
		count: () =>
			[...standing.values()].reduce(
				(n, place) =>
					n + place.boxes.filter((b) => b.instance.isEnabled()).length,
				0,
			),
	};
}
