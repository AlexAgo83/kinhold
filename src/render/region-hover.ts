import "@babylonjs/core/Layers/effectLayerSceneComponent.js";
import type { Ray } from "@babylonjs/core/Culling/ray.js";
import { HighlightLayer } from "@babylonjs/core/Layers/highlightLayer.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import "@babylonjs/core/Rendering/outlineRenderer.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { MapPoint } from "../sim/point";
import { pawnPickRadius } from "./field-picking";

/** What lies under the pointer: a key that names it, and the meshes that make it up. */
export type Hovered = {
	key: string;
	meshes: () => readonly unknown[];
	/** Outline thickness in model units; small things need a thicker line. */
	width?: number;
};

const glow = Color3.FromHexString("#f7e5b3");
/** Default outline thickness in model units. */
const outline = 0.035;

/**
 * Lights up whatever interactive thing the pointer rests on (a character, a chest, loot, a bush).
 * `find` takes a point in CSS pixels on the canvas, or the id of the loot marker the pointer rests on;
 * nothing glows while a button is held.
 */
export function regionHover(
	canvas: HTMLCanvasElement,
	scene: Scene,
	find: (screen: MapPoint, marker?: string) => Hovered | undefined,
) {
	let shown: { key: string; meshes: AbstractMesh[] } | undefined;
	const clear = () => {
		if (!shown) return;
		for (const mesh of shown.meshes)
			if (!mesh.isDisposed()) mesh.renderOutline = false;
		shown = undefined;
		canvas.style.cursor = "";
		delete canvas.dataset.hover;
		delete canvas.dataset.hoverMeshes;
	};
	document.addEventListener("pointermove", (event) => {
		if (event.buttons) return clear();
		const over = event.target instanceof Element ? event.target : undefined;
		const marker = over?.closest<HTMLElement>(".kf-loot-marker")?.dataset.loot;
		if (over !== canvas && !marker) return clear();
		const bounds = canvas.getBoundingClientRect();
		const found = find(
			{ x: event.clientX - bounds.left, y: event.clientY - bounds.top },
			marker,
		);
		if (found?.key === shown?.key) return;
		clear();
		if (!found) return;
		const meshes = found
			.meshes()
			.filter((mesh): mesh is AbstractMesh => mesh instanceof AbstractMesh);
		for (const mesh of meshes) {
			mesh.outlineColor = glow;
			mesh.outlineWidth = found.width ?? outline;
			mesh.renderOutline = true;
		}
		shown = { key: found.key, meshes };
		canvas.style.cursor = "pointer";
		canvas.dataset.hover = found.key;
		canvas.dataset.hoverMeshes = meshes
			.map((mesh) => mesh.getClassName())
			.join();
	});
	document.addEventListener("pointerleave", clear);
}

/** Loot is small on screen: draw it with a thicker line than a figure. */
const lootOutline = 0.09;

type Sources = {
	scene: Scene;
	members: {
		figure: TransformNode;
		marker(
			project: (point: Vector3) => MapPoint & { visible: boolean },
		): MapPoint & { visible: boolean };
	}[];
	project: (point: Vector3) => MapPoint & { visible: boolean };
	ray: (screen: MapPoint) => Ray;
	/** The living ditchdogs: which one lies under a screen point, and its meshes. */
	dogs: {
		at(screen: MapPoint): number;
		meshes(index: number): readonly unknown[];
	};
	loot: {
		picks(mesh: AbstractMesh): boolean;
		pick(mesh: AbstractMesh): string | undefined;
	};
	/** True for the ground and the horizon, which block the view of what lies behind them. */
	ground: (mesh: AbstractMesh) => boolean;
};

/** What the pointer rests on: a loot marker, a member, or loot seen in the world. */
export function hoverTarget(
	screen: MapPoint,
	markerId: string | undefined,
	{ scene, members, project, ray, loot, ground, dogs }: Sources,
): Hovered | undefined {
	const lootMeshes = (id: string) => () =>
		scene.meshes.filter((mesh) => loot.pick(mesh) === id);
	if (markerId)
		return { key: markerId, meshes: lootMeshes(markerId), width: lootOutline };
	const dog = dogs.at(screen);
	if (dog >= 0) return { key: `dog-${dog}`, meshes: () => dogs.meshes(dog) };
	const index = members.findIndex((member) => {
		const at = member.marker(project);
		return (
			at.visible &&
			Math.hypot(screen.x - at.x, screen.y - at.y) < pawnPickRadius
		);
	});
	const member = members[index];
	if (member)
		return {
			key: `member-${index}`,
			meshes: () =>
				member.figure
					.getChildMeshes()
					.filter((mesh) => mesh.name !== "selection"),
		};
	const hit = scene.pickWithRay(
		ray(screen),
		(mesh) => loot.picks(mesh) || ground(mesh),
	);
	const id = hit?.pickedMesh ? loot.pick(hit.pickedMesh) : undefined;
	return id === undefined
		? undefined
		: { key: id, meshes: lootMeshes(id), width: lootOutline };
}
